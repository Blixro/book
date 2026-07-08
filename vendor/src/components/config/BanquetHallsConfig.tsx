import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { serviceApi } from "../../services/api";
import { Modal, Field, Spinner, EmptyState } from "../ui";

// 56.2 — Banquet hall configuration (33+ fields: hall type, capacity,
// dimensions, features + base pricing model).

interface Hall {
  id: string;
  name: string;
  hallType: string;
  capacity?: { maximum?: number };
}

const HALL_TYPES = [
  "AC_BANQUET",
  "NON_AC",
  "OPEN_LAWN",
  "POOLSIDE",
  "TERRACE",
  "ROOFTOP",
];

function blankForm() {
  return {
    name: "",
    hallType: "AC_BANQUET",
    // capacity
    minimum: "50",
    maximum: "500",
    comfortable: "350",
    standing: "700",
    // dimensions
    length: "100",
    width: "60",
    height: "20",
    totalArea: "6000",
    carpetArea: "5500",
    // features
    stage: "",
    greenRoom: false,
    bridalRooms: "1",
    changingRooms: "2",
    washrooms: "4",
    parking: "100",
    // pricing
    pricingModel: "PER_PLATE",
    perPlateVeg: "",
    perPlateNonVeg: "",
    hallRent: "",
    packagePrice: "",
  };
}

export default function BanquetHallsConfig({
  serviceId,
}: {
  serviceId: string;
}) {
  const [halls, setHalls] = useState<Hall[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(blankForm());

  const load = async () => {
    setLoading(true);
    try {
      const res = await serviceApi.listBanquetHalls(serviceId);
      setHalls(res.data.data ?? []);
    } catch {
      toast.error("Failed to load banquet halls");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [serviceId]);

  const set = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.name) {
      toast.error("Hall name is required");
      return;
    }
    setSaving(true);
    try {
      const pricing: Record<string, unknown> = {
        pricingModel: form.pricingModel,
      };
      if (form.pricingModel === "PER_PLATE") {
        if (form.perPlateVeg) pricing.perPlateVeg = Number(form.perPlateVeg);
        if (form.perPlateNonVeg)
          pricing.perPlateNonVeg = Number(form.perPlateNonVeg);
      } else if (form.pricingModel === "HALL_RENT") {
        pricing.hallRent = Number(form.hallRent || 0);
      } else {
        pricing.packagePrice = Number(form.packagePrice || 0);
      }

      await serviceApi.createBanquetHall(serviceId, {
        name: form.name,
        hallType: form.hallType,
        capacity: {
          minimum: Number(form.minimum),
          maximum: Number(form.maximum),
          comfortable: Number(form.comfortable),
          standing: Number(form.standing),
        },
        dimensions: {
          length: Number(form.length),
          width: Number(form.width),
          height: Number(form.height),
          totalArea: Number(form.totalArea),
          carpetArea: Number(form.carpetArea),
        },
        features: {
          stage: form.stage || undefined,
          greenRoom: form.greenRoom,
          bridalRooms: Number(form.bridalRooms),
          changingRooms: Number(form.changingRooms),
          washrooms: Number(form.washrooms),
          parking: Number(form.parking),
        },
        pricing,
      });
      toast.success("Banquet hall added");
      setOpen(false);
      setForm(blankForm());
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to add hall");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await serviceApi.deleteBanquetHall(serviceId, id);
      toast.success("Hall removed");
      load();
    } catch {
      toast.error("Failed to remove");
    }
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-gray-900">Banquet Halls</h3>
        <button className="btn-primary" onClick={() => setOpen(true)}>
          + Add Hall
        </button>
      </div>

      {halls.length === 0 ? (
        <EmptyState title="No halls yet" icon="🎪" />
      ) : (
        <div className="space-y-3">
          {halls.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between border border-gray-200 rounded-lg p-4"
            >
              <div>
                <p className="font-medium text-gray-900">{h.name}</p>
                <p className="text-sm text-gray-500">
                  {h.hallType} · up to {h.capacity?.maximum ?? "—"} guests
                </p>
              </div>
              <button
                className="text-red-600 text-sm"
                onClick={() => remove(h.id)}
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} title="Add Banquet Hall" onClose={() => setOpen(false)} size="xl">
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Hall Name" required>
              <input
                className="input-field"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
              />
            </Field>
            <Field label="Hall Type">
              <select
                className="input-field"
                value={form.hallType}
                onChange={(e) => set("hallType", e.target.value)}
              >
                {HALL_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
          </div>

          <Section title="Capacity">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {(
                [
                  ["minimum", "Minimum"],
                  ["maximum", "Maximum"],
                  ["comfortable", "Comfortable"],
                  ["standing", "Standing"],
                ] as const
              ).map(([k, label]) => (
                <Field key={k} label={label}>
                  <input
                    type="number"
                    className="input-field"
                    value={(form as unknown as Record<string, string>)[k]}
                    onChange={(e) => set(k, e.target.value)}
                  />
                </Field>
              ))}
            </div>
          </Section>

          <Section title="Dimensions (ft)">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {(
                [
                  ["length", "Length"],
                  ["width", "Width"],
                  ["height", "Height"],
                  ["totalArea", "Total Area (sq ft)"],
                  ["carpetArea", "Carpet Area (sq ft)"],
                ] as const
              ).map(([k, label]) => (
                <Field key={k} label={label}>
                  <input
                    type="number"
                    className="input-field"
                    value={(form as unknown as Record<string, string>)[k]}
                    onChange={(e) => set(k, e.target.value)}
                  />
                </Field>
              ))}
            </div>
          </Section>

          <Section title="Features">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <Field label="Stage Dimensions">
                <input
                  className="input-field"
                  value={form.stage}
                  onChange={(e) => set("stage", e.target.value)}
                  placeholder="e.g. 20x15 ft"
                />
              </Field>
              <Field label="Bridal Rooms">
                <input
                  type="number"
                  className="input-field"
                  value={form.bridalRooms}
                  onChange={(e) => set("bridalRooms", e.target.value)}
                />
              </Field>
              <Field label="Changing Rooms">
                <input
                  type="number"
                  className="input-field"
                  value={form.changingRooms}
                  onChange={(e) => set("changingRooms", e.target.value)}
                />
              </Field>
              <Field label="Washrooms">
                <input
                  type="number"
                  className="input-field"
                  value={form.washrooms}
                  onChange={(e) => set("washrooms", e.target.value)}
                />
              </Field>
              <Field label="Parking Capacity">
                <input
                  type="number"
                  className="input-field"
                  value={form.parking}
                  onChange={(e) => set("parking", e.target.value)}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm mt-6">
                <input
                  type="checkbox"
                  checked={form.greenRoom}
                  onChange={(e) => set("greenRoom", e.target.checked)}
                />
                Green room
              </label>
            </div>
          </Section>

          <Section title="Pricing">
            <Field label="Pricing Model">
              <select
                className="input-field max-w-xs"
                value={form.pricingModel}
                onChange={(e) => set("pricingModel", e.target.value)}
              >
                <option value="PER_PLATE">Per plate</option>
                <option value="HALL_RENT">Hall rent</option>
                <option value="FULL_PACKAGE">Full package</option>
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-4 mt-3">
              {form.pricingModel === "PER_PLATE" && (
                <>
                  <Field label="Per Plate Veg (₹)">
                    <input
                      type="number"
                      className="input-field"
                      value={form.perPlateVeg}
                      onChange={(e) => set("perPlateVeg", e.target.value)}
                    />
                  </Field>
                  <Field label="Per Plate Non-Veg (₹)">
                    <input
                      type="number"
                      className="input-field"
                      value={form.perPlateNonVeg}
                      onChange={(e) => set("perPlateNonVeg", e.target.value)}
                    />
                  </Field>
                </>
              )}
              {form.pricingModel === "HALL_RENT" && (
                <Field label="Hall Rent (₹)">
                  <input
                    type="number"
                    className="input-field"
                    value={form.hallRent}
                    onChange={(e) => set("hallRent", e.target.value)}
                  />
                </Field>
              )}
              {form.pricingModel === "FULL_PACKAGE" && (
                <Field label="Package Price (₹)">
                  <input
                    type="number"
                    className="input-field"
                    value={form.packagePrice}
                    onChange={(e) => set("packagePrice", e.target.value)}
                  />
                </Field>
              )}
            </div>
          </Section>

          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={submit} disabled={saving}>
              {saving ? "Saving..." : "Save Hall"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="font-medium text-gray-800 mb-2 text-sm uppercase tracking-wide">
        {title}
      </p>
      {children}
    </div>
  );
}
