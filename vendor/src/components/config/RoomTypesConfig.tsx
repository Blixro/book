import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { serviceApi } from "../../services/api";
import { formatCurrency } from "../../utils/format";
import { Modal, Field, Spinner, EmptyState } from "../ui";

// 56.2 — Hotel room type configuration (30+ fields: physical attributes, bed
// config, bathroom config, room amenities, occupancy, inventory & pricing).

interface RoomType {
  id: string;
  name: string;
  code: string;
  roomSize?: number;
  view?: string;
  totalRooms: number;
  availableRooms?: number;
  pricing?: { basePrice?: number };
}

const BED_TYPES = ["SINGLE", "DOUBLE", "QUEEN", "KING", "TWIN"];
const MATTRESS = ["SPRING", "MEMORY_FOAM", "ORTHOPEDIC"];
const PILLOW = ["FEATHER", "MEMORY_FOAM", "CERVICAL"];
const BATH_TYPES = ["WESTERN", "INDIAN", "BOTH"];
const HOT_WATER = ["GEYSER", "SOLAR", "CENTRAL"];
const VIEWS = ["CITY", "GARDEN", "POOL", "MOUNTAIN", "SEA"];
const ROOM_AMENITIES = [
  "airConditioning",
  "tv",
  "wifi",
  "minibar",
  "safe",
  "roomService",
  "teaCoffeeMaker",
  "hairDryer",
  "iron",
  "workDesk",
  "balcony",
  "intercom",
];

function blankForm() {
  return {
    name: "",
    code: "",
    description: "",
    roomSize: "",
    view: "CITY",
    smoking: false,
    floor: "",
    roomNumbers: "",
    totalRooms: "1",
    availableRooms: "1",
    basePrice: "",
    weekendPrice: "",
    // bed
    bedType: "QUEEN",
    bedSize: "6x6",
    mattressType: "SPRING",
    pillowCount: "2",
    pillowType: "FEATHER",
    extraBedAvailable: false,
    extraBedCharge: "",
    // bathroom
    attached: true,
    bathType: "WESTERN",
    hotWater: "GEYSER",
    bathtub: false,
    jacuzzi: false,
    // occupancy
    minOccupancy: "1",
    standardOccupancy: "2",
    maxOccupancy: "3",
    maxAdults: "2",
    maxChildren: "1",
    amenities: [] as string[],
  };
}

export default function RoomTypesConfig({ serviceId }: { serviceId: string }) {
  const [rooms, setRooms] = useState<RoomType[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(blankForm());

  const load = async () => {
    setLoading(true);
    try {
      const res = await serviceApi.listRoomTypes(serviceId);
      setRooms(res.data.data ?? []);
    } catch {
      toast.error("Failed to load room types");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [serviceId]);

  const set = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  const toggleAmenity = (a: string) =>
    setForm((f) => ({
      ...f,
      amenities: f.amenities.includes(a)
        ? f.amenities.filter((x) => x !== a)
        : [...f.amenities, a],
    }));

  const submit = async () => {
    if (!form.name || !form.code) {
      toast.error("Name and code are required");
      return;
    }
    setSaving(true);
    try {
      const amenityMap: Record<string, boolean> = {};
      ROOM_AMENITIES.forEach((a) => (amenityMap[a] = form.amenities.includes(a)));
      await serviceApi.createRoomType(serviceId, {
        name: form.name,
        code: form.code,
        description: form.description || undefined,
        roomSize: form.roomSize ? Number(form.roomSize) : undefined,
        view: form.view,
        smoking: form.smoking,
        floor: form.floor
          ? form.floor.split(",").map((s) => s.trim()).filter(Boolean)
          : [],
        roomNumbers: form.roomNumbers
          ? form.roomNumbers.split(",").map((s) => s.trim()).filter(Boolean)
          : [],
        totalRooms: Number(form.totalRooms),
        availableRooms: Number(form.availableRooms),
        bedConfig: {
          bedType: form.bedType,
          bedSize: form.bedSize,
          mattressType: form.mattressType,
          pillowCount: Number(form.pillowCount),
          pillowType: form.pillowType,
          extraBedAvailable: form.extraBedAvailable,
          extraBedCharge: form.extraBedCharge
            ? Number(form.extraBedCharge)
            : undefined,
        },
        bathroom: {
          attached: form.attached,
          type: form.bathType,
          hotWater: form.hotWater,
          bathtub: form.bathtub,
          jacuzzi: form.jacuzzi,
          amenities: [],
        },
        amenities: amenityMap,
        occupancy: {
          minOccupancy: Number(form.minOccupancy),
          standardOccupancy: Number(form.standardOccupancy),
          maxOccupancy: Number(form.maxOccupancy),
          maxAdults: Number(form.maxAdults),
          maxChildren: Number(form.maxChildren),
        },
        pricing: {
          basePrice: form.basePrice ? Number(form.basePrice) : 0,
          weekendPrice: form.weekendPrice
            ? Number(form.weekendPrice)
            : undefined,
          currency: "INR",
        },
      });
      toast.success("Room type added");
      setOpen(false);
      setForm(blankForm());
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to add room type");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await serviceApi.deleteRoomType(serviceId, id);
      toast.success("Room type removed");
      load();
    } catch {
      toast.error("Failed to remove");
    }
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-gray-900">Room Types</h3>
        <button className="btn-primary" onClick={() => setOpen(true)}>
          + Add Room Type
        </button>
      </div>

      {rooms.length === 0 ? (
        <EmptyState title="No room types yet" icon="🛏️" />
      ) : (
        <div className="space-y-3">
          {rooms.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between border border-gray-200 rounded-lg p-4"
            >
              <div>
                <p className="font-medium text-gray-900">
                  {r.name}{" "}
                  <span className="text-xs text-gray-400">({r.code})</span>
                </p>
                <p className="text-sm text-gray-500">
                  {r.roomSize ? `${r.roomSize} sq ft · ` : ""}
                  {r.view} · {r.totalRooms} rooms ·{" "}
                  {formatCurrency(r.pricing?.basePrice)}
                </p>
              </div>
              <button
                className="text-red-600 text-sm"
                onClick={() => remove(r.id)}
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title="Add Room Type"
        onClose={() => setOpen(false)}
        size="xl"
      >
        <div className="space-y-5">
          <Section title="Basics">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Name" required>
                <input
                  className="input-field"
                  value={form.name}
                  onChange={(e) => set("name", e.target.value)}
                />
              </Field>
              <Field label="Code" required>
                <input
                  className="input-field"
                  value={form.code}
                  onChange={(e) => set("code", e.target.value)}
                />
              </Field>
              <Field label="Room Size (sq ft)">
                <input
                  type="number"
                  className="input-field"
                  value={form.roomSize}
                  onChange={(e) => set("roomSize", e.target.value)}
                />
              </Field>
              <Field label="View">
                <select
                  className="input-field"
                  value={form.view}
                  onChange={(e) => set("view", e.target.value)}
                >
                  {VIEWS.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </Field>
              <Field label="Floors" hint="Comma separated">
                <input
                  className="input-field"
                  value={form.floor}
                  onChange={(e) => set("floor", e.target.value)}
                />
              </Field>
              <Field label="Room Numbers" hint="Comma separated">
                <input
                  className="input-field"
                  value={form.roomNumbers}
                  onChange={(e) => set("roomNumbers", e.target.value)}
                />
              </Field>
              <Field label="Description" className="col-span-2">
                <textarea
                  className="input-field"
                  rows={2}
                  value={form.description}
                  onChange={(e) => set("description", e.target.value)}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.smoking}
                  onChange={(e) => set("smoking", e.target.checked)}
                />
                Smoking allowed
              </label>
            </div>
          </Section>

          <Section title="Bed Configuration">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <Field label="Bed Type">
                <select
                  className="input-field"
                  value={form.bedType}
                  onChange={(e) => set("bedType", e.target.value)}
                >
                  {BED_TYPES.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </Field>
              <Field label="Bed Size">
                <input
                  className="input-field"
                  value={form.bedSize}
                  onChange={(e) => set("bedSize", e.target.value)}
                />
              </Field>
              <Field label="Mattress">
                <select
                  className="input-field"
                  value={form.mattressType}
                  onChange={(e) => set("mattressType", e.target.value)}
                >
                  {MATTRESS.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </Field>
              <Field label="Pillow Count">
                <input
                  type="number"
                  className="input-field"
                  value={form.pillowCount}
                  onChange={(e) => set("pillowCount", e.target.value)}
                />
              </Field>
              <Field label="Pillow Type">
                <select
                  className="input-field"
                  value={form.pillowType}
                  onChange={(e) => set("pillowType", e.target.value)}
                >
                  {PILLOW.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </Field>
              <Field label="Extra Bed Charge (₹)">
                <input
                  type="number"
                  className="input-field"
                  value={form.extraBedCharge}
                  onChange={(e) => set("extraBedCharge", e.target.value)}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.extraBedAvailable}
                  onChange={(e) => set("extraBedAvailable", e.target.checked)}
                />
                Extra bed available
              </label>
            </div>
          </Section>

          <Section title="Bathroom">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <Field label="Type">
                <select
                  className="input-field"
                  value={form.bathType}
                  onChange={(e) => set("bathType", e.target.value)}
                >
                  {BATH_TYPES.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </Field>
              <Field label="Hot Water">
                <select
                  className="input-field"
                  value={form.hotWater}
                  onChange={(e) => set("hotWater", e.target.value)}
                >
                  {HOT_WATER.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </Field>
              <div className="flex flex-col gap-2 justify-center text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.attached}
                    onChange={(e) => set("attached", e.target.checked)}
                  />
                  Attached
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.bathtub}
                    onChange={(e) => set("bathtub", e.target.checked)}
                  />
                  Bathtub
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.jacuzzi}
                    onChange={(e) => set("jacuzzi", e.target.checked)}
                  />
                  Jacuzzi
                </label>
              </div>
            </div>
          </Section>

          <Section title="Room Amenities">
            <div className="flex flex-wrap gap-2">
              {ROOM_AMENITIES.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleAmenity(a)}
                  className={`px-3 py-1.5 rounded-full text-sm border ${
                    form.amenities.includes(a)
                      ? "bg-primary-500 text-white border-primary-500"
                      : "bg-white text-gray-700 border-gray-300"
                  }`}
                >
                  {a}
                </button>
              ))}
            </div>
          </Section>

          <Section title="Occupancy & Inventory">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <Field label="Min Occupancy">
                <input
                  type="number"
                  className="input-field"
                  value={form.minOccupancy}
                  onChange={(e) => set("minOccupancy", e.target.value)}
                />
              </Field>
              <Field label="Standard Occupancy">
                <input
                  type="number"
                  className="input-field"
                  value={form.standardOccupancy}
                  onChange={(e) => set("standardOccupancy", e.target.value)}
                />
              </Field>
              <Field label="Max Occupancy">
                <input
                  type="number"
                  className="input-field"
                  value={form.maxOccupancy}
                  onChange={(e) => set("maxOccupancy", e.target.value)}
                />
              </Field>
              <Field label="Max Adults">
                <input
                  type="number"
                  className="input-field"
                  value={form.maxAdults}
                  onChange={(e) => set("maxAdults", e.target.value)}
                />
              </Field>
              <Field label="Max Children">
                <input
                  type="number"
                  className="input-field"
                  value={form.maxChildren}
                  onChange={(e) => set("maxChildren", e.target.value)}
                />
              </Field>
              <Field label="Total Rooms" required>
                <input
                  type="number"
                  className="input-field"
                  value={form.totalRooms}
                  onChange={(e) => set("totalRooms", e.target.value)}
                />
              </Field>
              <Field label="Available Rooms">
                <input
                  type="number"
                  className="input-field"
                  value={form.availableRooms}
                  onChange={(e) => set("availableRooms", e.target.value)}
                />
              </Field>
            </div>
          </Section>

          <Section title="Pricing">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Base Price (₹/night)">
                <input
                  type="number"
                  className="input-field"
                  value={form.basePrice}
                  onChange={(e) => set("basePrice", e.target.value)}
                />
              </Field>
              <Field label="Weekend Price (₹/night)">
                <input
                  type="number"
                  className="input-field"
                  value={form.weekendPrice}
                  onChange={(e) => set("weekendPrice", e.target.value)}
                />
              </Field>
            </div>
          </Section>

          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={submit} disabled={saving}>
              {saving ? "Saving..." : "Save Room Type"}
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
