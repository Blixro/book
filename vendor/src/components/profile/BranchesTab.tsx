import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { vendorApi } from "../../services/api";
import { Spinner, EmptyState, Modal, Field, StatusBadge } from "../ui";
import type { VendorBranch } from "../../types";

// 60 — Branch management (create / edit / delete branches).

function blank() {
  return {
    name: "",
    line1: "",
    city: "",
    state: "",
    pincode: "",
    manager: "",
    phone: "",
    email: "",
  };
}

export default function BranchesTab() {
  const [branches, setBranches] = useState<VendorBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(blank());
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await vendorApi.getBranches();
      setBranches(res.data.data ?? []);
    } catch {
      toast.error("Failed to load branches");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const openCreate = () => {
    setEditId(null);
    setForm(blank());
    setOpen(true);
  };

  const openEdit = (b: VendorBranch) => {
    setEditId(b.id);
    setForm({
      name: b.name ?? "",
      line1: b.address?.line1 ?? "",
      city: b.address?.city ?? "",
      state: b.address?.state ?? "",
      pincode: b.address?.pincode ?? "",
      manager: b.manager ?? "",
      phone: b.phone ?? "",
      email: b.email ?? "",
    });
    setOpen(true);
  };

  const submit = async () => {
    if (!form.name || !form.line1 || !form.city || !form.state) {
      toast.error("Name and address are required");
      return;
    }
    const payload: Record<string, unknown> = {
      name: form.name,
      address: {
        line1: form.line1,
        city: form.city,
        state: form.state,
        pincode: form.pincode,
        country: "India",
      },
      manager: form.manager || undefined,
      phone: form.phone || undefined,
      email: form.email || undefined,
    };
    setBusy(true);
    try {
      if (editId) {
        await vendorApi.updateBranch(editId, payload);
        toast.success("Branch updated");
      } else {
        await vendorApi.createBranch(payload);
        toast.success("Branch created");
      }
      setOpen(false);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to save branch");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await vendorApi.deleteBranch(id);
      toast.success("Branch deleted");
      load();
    } catch {
      toast.error("Failed to delete");
    }
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-gray-900">Branches</h3>
        <button className="btn-primary" onClick={openCreate}>
          + Add Branch
        </button>
      </div>

      {branches.length === 0 ? (
        <EmptyState title="No branches yet" icon="🏢" />
      ) : (
        <div className="space-y-3">
          {branches.map((b) => (
            <div
              key={b.id}
              className="flex items-center justify-between border border-gray-200 rounded-lg p-4"
            >
              <div>
                <p className="font-medium text-gray-900">
                  {b.name} <StatusBadge status={b.status} />
                </p>
                <p className="text-sm text-gray-500">
                  {[b.address?.city, b.address?.state]
                    .filter(Boolean)
                    .join(", ")}
                  {b.manager ? ` · ${b.manager}` : ""}
                  {b.phone ? ` · ${b.phone}` : ""}
                </p>
              </div>
              <div className="flex gap-3">
                <button
                  className="text-primary-600 text-sm"
                  onClick={() => openEdit(b)}
                >
                  Edit
                </button>
                <button
                  className="text-red-600 text-sm"
                  onClick={() => remove(b.id)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        title={editId ? "Edit Branch" : "Add Branch"}
        onClose={() => setOpen(false)}
      >
        <div className="grid grid-cols-2 gap-4">
          <Field label="Branch Name" required className="col-span-2">
            <input
              className="input-field"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
            />
          </Field>
          <Field label="Address" required className="col-span-2">
            <input
              className="input-field"
              value={form.line1}
              onChange={(e) => set("line1", e.target.value)}
            />
          </Field>
          <Field label="City" required>
            <input
              className="input-field"
              value={form.city}
              onChange={(e) => set("city", e.target.value)}
            />
          </Field>
          <Field label="State" required>
            <input
              className="input-field"
              value={form.state}
              onChange={(e) => set("state", e.target.value)}
            />
          </Field>
          <Field label="Pincode">
            <input
              className="input-field"
              value={form.pincode}
              onChange={(e) => set("pincode", e.target.value)}
            />
          </Field>
          <Field label="Manager">
            <input
              className="input-field"
              value={form.manager}
              onChange={(e) => set("manager", e.target.value)}
            />
          </Field>
          <Field label="Phone" hint="10 digits">
            <input
              className="input-field"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
            />
          </Field>
          <Field label="Email">
            <input
              className="input-field"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
            />
          </Field>
        </div>
        <div className="flex justify-end gap-2 mt-4">
          <button className="btn-secondary" onClick={() => setOpen(false)}>
            Cancel
          </button>
          <button className="btn-primary" onClick={submit} disabled={busy}>
            {busy ? "Saving..." : "Save"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
