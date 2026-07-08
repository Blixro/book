import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { serviceApi } from "../../services/api";
import { formatCurrency } from "../../utils/format";
import { Modal, Field, Spinner, EmptyState } from "../ui";

// 56.2 — Food menu builder with nested categories -> items + per-plate pricing
// and live counters.

interface MenuItemForm {
  name: string;
  description: string;
  spiceLevel: string;
}
interface CategoryForm {
  name: string;
  items: MenuItemForm[];
}
interface FoodMenu {
  id: string;
  name: string;
  menuType: string;
  perPlatePrice: number;
  categories?: { name: string; items: unknown[] }[];
}

const MENU_TYPES = [
  "VEG",
  "NON_VEG",
  "JAIN",
  "VEG_EGG",
  "PREMIUM_NON_VEG",
  "CHINESE",
  "CONTINENTAL",
];

export default function FoodMenusConfig({ serviceId }: { serviceId: string }) {
  const [menus, setMenus] = useState<FoodMenu[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState("");
  const [menuType, setMenuType] = useState("VEG");
  const [perPlatePrice, setPerPlatePrice] = useState("");
  const [minimumOrder, setMinimumOrder] = useState("");
  const [categories, setCategories] = useState<CategoryForm[]>([
    { name: "Starters", items: [{ name: "", description: "", spiceLevel: "" }] },
  ]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await serviceApi.listFoodMenus(serviceId);
      setMenus(res.data.data ?? []);
    } catch {
      toast.error("Failed to load food menus");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [serviceId]);

  const reset = () => {
    setName("");
    setMenuType("VEG");
    setPerPlatePrice("");
    setMinimumOrder("");
    setCategories([
      { name: "Starters", items: [{ name: "", description: "", spiceLevel: "" }] },
    ]);
  };

  const addCategory = () =>
    setCategories((c) => [
      ...c,
      { name: "", items: [{ name: "", description: "", spiceLevel: "" }] },
    ]);

  const addItem = (ci: number) =>
    setCategories((c) =>
      c.map((cat, i) =>
        i === ci
          ? { ...cat, items: [...cat.items, { name: "", description: "", spiceLevel: "" }] }
          : cat
      )
    );

  const submit = async () => {
    if (!name || !perPlatePrice) {
      toast.error("Menu name and per-plate price are required");
      return;
    }
    const cleanCategories = categories
      .map((c) => ({
        name: c.name.trim(),
        items: c.items
          .filter((it) => it.name.trim())
          .map((it) => ({
            name: it.name.trim(),
            description: it.description || undefined,
            spiceLevel: it.spiceLevel ? Number(it.spiceLevel) : undefined,
          })),
      }))
      .filter((c) => c.name && c.items.length > 0);

    if (cleanCategories.length === 0) {
      toast.error("Add at least one category with one item");
      return;
    }

    setSaving(true);
    try {
      await serviceApi.createFoodMenu(serviceId, {
        name,
        menuType,
        perPlatePrice: Number(perPlatePrice),
        minimumOrder: minimumOrder ? Number(minimumOrder) : undefined,
        categories: cleanCategories,
      });
      toast.success("Menu created");
      setOpen(false);
      reset();
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to create menu");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await serviceApi.deleteFoodMenu(serviceId, id);
      toast.success("Menu removed");
      load();
    } catch {
      toast.error("Failed to remove");
    }
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-gray-900">Food Menus</h3>
        <button className="btn-primary" onClick={() => setOpen(true)}>
          + Build Menu
        </button>
      </div>

      {menus.length === 0 ? (
        <EmptyState title="No menus yet" icon="🍽️" />
      ) : (
        <div className="space-y-3">
          {menus.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between border border-gray-200 rounded-lg p-4"
            >
              <div>
                <p className="font-medium text-gray-900">
                  {m.name}{" "}
                  <span className="badge badge-info ml-1">{m.menuType}</span>
                </p>
                <p className="text-sm text-gray-500">
                  {formatCurrency(m.perPlatePrice)}/plate ·{" "}
                  {m.categories?.length ?? 0} categories
                </p>
              </div>
              <button
                className="text-red-600 text-sm"
                onClick={() => remove(m.id)}
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} title="Build Food Menu" onClose={() => setOpen(false)} size="lg">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Menu Name" required>
              <input
                className="input-field"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            <Field label="Menu Type">
              <select
                className="input-field"
                value={menuType}
                onChange={(e) => setMenuType(e.target.value)}
              >
                {MENU_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Per Plate Price (₹)" required>
              <input
                type="number"
                className="input-field"
                value={perPlatePrice}
                onChange={(e) => setPerPlatePrice(e.target.value)}
              />
            </Field>
            <Field label="Minimum Order (plates)">
              <input
                type="number"
                className="input-field"
                value={minimumOrder}
                onChange={(e) => setMinimumOrder(e.target.value)}
              />
            </Field>
          </div>

          <div className="space-y-4">
            {categories.map((cat, ci) => (
              <div
                key={ci}
                className="border border-gray-200 rounded-lg p-3 bg-gray-50"
              >
                <input
                  className="input-field mb-2 font-medium"
                  placeholder="Category name (e.g. Main Course)"
                  value={cat.name}
                  onChange={(e) =>
                    setCategories((c) =>
                      c.map((x, i) =>
                        i === ci ? { ...x, name: e.target.value } : x
                      )
                    )
                  }
                />
                {cat.items.map((it, ii) => (
                  <div key={ii} className="grid grid-cols-12 gap-2 mb-2">
                    <input
                      className="input-field col-span-5"
                      placeholder="Item name"
                      value={it.name}
                      onChange={(e) =>
                        setCategories((c) =>
                          c.map((x, i) =>
                            i === ci
                              ? {
                                  ...x,
                                  items: x.items.map((y, j) =>
                                    j === ii
                                      ? { ...y, name: e.target.value }
                                      : y
                                  ),
                                }
                              : x
                          )
                        )
                      }
                    />
                    <input
                      className="input-field col-span-5"
                      placeholder="Description"
                      value={it.description}
                      onChange={(e) =>
                        setCategories((c) =>
                          c.map((x, i) =>
                            i === ci
                              ? {
                                  ...x,
                                  items: x.items.map((y, j) =>
                                    j === ii
                                      ? { ...y, description: e.target.value }
                                      : y
                                  ),
                                }
                              : x
                          )
                        )
                      }
                    />
                    <input
                      type="number"
                      min="0"
                      max="5"
                      className="input-field col-span-2"
                      placeholder="🌶️"
                      value={it.spiceLevel}
                      onChange={(e) =>
                        setCategories((c) =>
                          c.map((x, i) =>
                            i === ci
                              ? {
                                  ...x,
                                  items: x.items.map((y, j) =>
                                    j === ii
                                      ? { ...y, spiceLevel: e.target.value }
                                      : y
                                  ),
                                }
                              : x
                          )
                        )
                      }
                    />
                  </div>
                ))}
                <button
                  type="button"
                  className="text-primary-600 text-sm"
                  onClick={() => addItem(ci)}
                >
                  + Add item
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn-secondary text-sm"
              onClick={addCategory}
            >
              + Add category
            </button>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={submit} disabled={saving}>
              {saving ? "Saving..." : "Save Menu"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
