import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { serviceApi } from "../../services/api";
import { formatCurrency } from "../../utils/format";
import { Modal, Field, Spinner, EmptyState } from "../ui";

// 56.2 — Decoration package creator (4 tiers + inclusions + setup time).

interface DecorationPackage {
  id: string;
  name: string;
  tier: string;
  price: number;
  inclusions?: string[];
}

const TIERS = ["BASIC", "STANDARD", "PREMIUM", "LUXURY"];

export default function DecorationPackagesConfig({
  serviceId,
}: {
  serviceId: string;
}) {
  const [packages, setPackages] = useState<DecorationPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [tier, setTier] = useState("STANDARD");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [setupTime, setSetupTime] = useState("");
  const [inclusions, setInclusions] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await serviceApi.listDecorationPackages(serviceId);
      setPackages(res.data.data ?? []);
    } catch {
      toast.error("Failed to load decoration packages");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [serviceId]);

  const reset = () => {
    setName("");
    setTier("STANDARD");
    setDescription("");
    setPrice("");
    setSetupTime("");
    setInclusions("");
  };

  const submit = async () => {
    const incList = inclusions
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!name || !price || incList.length === 0) {
      toast.error("Name, price and at least one inclusion are required");
      return;
    }
    setSaving(true);
    try {
      await serviceApi.createDecorationPackage(serviceId, {
        name,
        tier,
        description: description || undefined,
        price: Number(price),
        setupTime: setupTime ? Number(setupTime) : undefined,
        inclusions: incList,
      });
      toast.success("Decoration package created");
      setOpen(false);
      reset();
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create package");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await serviceApi.deleteDecorationPackage(serviceId, id);
      toast.success("Package removed");
      load();
    } catch {
      toast.error("Failed to remove");
    }
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-gray-900">Decoration Packages</h3>
        <button className="btn-primary" onClick={() => setOpen(true)}>
          + Add Package
        </button>
      </div>

      {packages.length === 0 ? (
        <EmptyState title="No packages yet" icon="🎀" />
      ) : (
        <div className="space-y-3">
          {packages.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between border border-gray-200 rounded-lg p-4"
            >
              <div>
                <p className="font-medium text-gray-900">
                  {p.name}{" "}
                  <span className="badge badge-info ml-1">{p.tier}</span>
                </p>
                <p className="text-sm text-gray-500">
                  {formatCurrency(p.price)} · {p.inclusions?.length ?? 0}{" "}
                  inclusions
                </p>
              </div>
              <button
                className="text-red-600 text-sm"
                onClick={() => remove(p.id)}
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title="Add Decoration Package"
        onClose={() => setOpen(false)}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Package Name" required>
              <input
                className="input-field"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field label="Tier">
              <select
                className="input-field"
                value={tier}
                onChange={(e) => setTier(e.target.value)}
              >
                {TIERS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Price (₹)" required>
              <input
                type="number"
                className="input-field"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </Field>
            <Field label="Setup Time (minutes)">
              <input
                type="number"
                className="input-field"
                value={setupTime}
                onChange={(e) => setSetupTime(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Description">
            <textarea
              className="input-field"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <Field
            label="Inclusions"
            required
            hint="Comma separated, e.g. Flowers, Lighting, Stage setup, Entry gate"
          >
            <textarea
              className="input-field"
              rows={2}
              value={inclusions}
              onChange={(e) => setInclusions(e.target.value)}
            />
          </Field>

          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={submit} disabled={saving}>
              {saving ? "Saving..." : "Save Package"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
