import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { vendorApi } from "../../services/api";
import { Spinner, EmptyState, Modal, Field, StatusBadge } from "../ui";
import type { VendorBranch, VendorStaff } from "../../types";

// 60 — Staff management (create / edit / delete staff, assign to a branch,
// capture role, experience and certifications). Mirrors the backend
// vendorStaffCreate/Update schemas (POST/PUT /vendors/staff).

function blank() {
  return {
    name: "",
    role: "",
    branchId: "",
    phone: "",
    email: "",
    experience: "",
    certifications: "",
    status: "ACTIVE" as "ACTIVE" | "INACTIVE",
  };
}

export default function StaffTab() {
  const [staff, setStaff] = useState<VendorStaff[]>([]);
  const [branches, setBranches] = useState<VendorBranch[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(blank());
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [s, b] = await Promise.allSettled([
        vendorApi.getStaff(),
        vendorApi.getBranches(),
      ]);
      if (s.status === "fulfilled") setStaff(s.value.data.data ?? []);
      if (b.status === "fulfilled") setBranches(b.value.data.data ?? []);
    } catch {
      toast.error("Failed to load staff");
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

  const openEdit = (m: VendorStaff) => {
    setEditId(m.id);
    setForm({
      name: m.name ?? "",
      role: m.role ?? "",
      branchId: m.branchId ?? "",
      phone: m.phone ?? "",
      email: m.email ?? "",
      experience: m.experience != null ? String(m.experience) : "",
      certifications: (m.certifications ?? []).join(", "),
      status: (m.status as "ACTIVE" | "INACTIVE") ?? "ACTIVE",
    });
    setOpen(true);
  };

  const submit = async () => {
    if (!form.name.trim() || !form.role.trim()) {
      toast.error("Name and role are required");
      return;
    }
    if (form.phone && !/^[0-9]{10}$/.test(form.phone)) {
      toast.error("Phone must be 10 digits");
      return;
    }
    const certifications = form.certifications
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);

    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      role: form.role.trim(),
      phone: form.phone || undefined,
      email: form.email || undefined,
      experience: form.experience ? Number(form.experience) : undefined,
      certifications: certifications.length ? certifications : undefined,
      status: form.status,
    };

    setBusy(true);
    try {
      if (editId) {
        // branchId may be set to null to unassign.
        await vendorApi.updateStaff(editId, {
          ...payload,
          branchId: form.branchId || null,
        });
        toast.success("Staff member updated");
      } else {
        await vendorApi.createStaff({
          ...payload,
          ...(form.branchId ? { branchId: form.branchId } : {}),
        });
        toast.success("Staff member added");
      }
      setOpen(false);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to save staff member");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await vendorApi.deleteStaff(id);
      toast.success("Staff member removed");
      load();
    } catch {
      toast.error("Failed to remove");
    }
  };

  const branchName = (id?: string | null) =>
    branches.find((b) => b.id === id)?.name;

  if (loading) return <Spinner />;

  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <h3 className="font-semibold text-gray-900">Staff</h3>
        <button className="btn-primary" onClick={openCreate}>
          + Add Staff
        </button>
      </div>

      {staff.length === 0 ? (
        <EmptyState
          title="No staff members yet"
          description="Add the people who deliver your services."
          icon="👥"
        />
      ) : (
        <div className="space-y-3">
          {staff.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between border border-gray-200 rounded-lg p-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 font-bold">
                  {m.name?.charAt(0) || "S"}
                </div>
                <div>
                  <p className="font-medium text-gray-900">
                    {m.name} <StatusBadge status={m.status} />
                  </p>
                  <p className="text-sm text-gray-500">
                    {m.role}
                    {m.experience != null ? ` · ${m.experience} yrs` : ""}
                    {branchName(m.branchId) ? ` · ${branchName(m.branchId)}` : ""}
                    {m.phone ? ` · ${m.phone}` : ""}
                  </p>
                  {m.certifications && m.certifications.length > 0 && (
                    <p className="text-xs text-gray-400 mt-0.5">
                      {m.certifications.join(", ")}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex gap-3">
                <button
                  className="text-primary-600 text-sm"
                  onClick={() => openEdit(m)}
                >
                  Edit
                </button>
                <button
                  className="text-red-600 text-sm"
                  onClick={() => remove(m.id)}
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
        title={editId ? "Edit Staff Member" : "Add Staff Member"}
        onClose={() => setOpen(false)}
      >
        <div className="grid grid-cols-2 gap-4">
          <Field label="Name" required>
            <input
              className="input-field"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
            />
          </Field>
          <Field label="Role" required>
            <input
              className="input-field"
              value={form.role}
              onChange={(e) => set("role", e.target.value)}
              placeholder="e.g. Makeup Artist"
            />
          </Field>
          <Field label="Branch">
            <select
              className="input-field"
              value={form.branchId}
              onChange={(e) => set("branchId", e.target.value)}
            >
              <option value="">Unassigned</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Status">
            <select
              className="input-field"
              value={form.status}
              onChange={(e) => set("status", e.target.value)}
            >
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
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
          <Field label="Experience (years)">
            <input
              type="number"
              className="input-field"
              value={form.experience}
              onChange={(e) => set("experience", e.target.value)}
            />
          </Field>
          <Field
            label="Certifications"
            className="col-span-2"
            hint="Comma separated"
          >
            <input
              className="input-field"
              value={form.certifications}
              onChange={(e) => set("certifications", e.target.value)}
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
