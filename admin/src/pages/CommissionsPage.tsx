import { useState, useEffect, useCallback } from "react";
import { admin, categories as categoriesApi } from "../services/api";
import toast from "react-hot-toast";
import Modal from "../components/Modal";
import { Loading, Empty, PageHeader } from "../components/States";
import { formatCurrency, formatDate, statusBadgeClass } from "../utils/format";

const SERVICE_TYPES = [
  "", "HOTEL", "BANQUET_HALL", "SALON", "TENT_HOUSE", "PHOTOGRAPHY", "CATERING", "DJ_MUSIC",
];

interface RuleForm {
  commissionPercentage: number;
  categoryId: string;
  serviceType: string;
  minAmount: string;
  maxAmount: string;
  effectiveFrom: string;
  effectiveUntil: string;
  status: "ACTIVE" | "INACTIVE";
}

const emptyForm: RuleForm = {
  commissionPercentage: 10,
  categoryId: "",
  serviceType: "",
  minAmount: "",
  maxAmount: "",
  effectiveFrom: "",
  effectiveUntil: "",
  status: "ACTIVE",
};

export default function CommissionsPage() {
  const [rules, setRules] = useState<any[]>([]);
  const [cats, setCats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<RuleForm>(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, c] = await Promise.allSettled([admin.getCommissionRules(), categoriesApi.getAll()]);
      if (r.status === "fulfilled") setRules(r.value.data.data || []);
      if (c.status === "fulfilled") setCats(c.value.data.data || []);
    } catch {
      toast.error("Failed to load commission rules");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (r: any) => {
    setEditing(r.id);
    setForm({
      commissionPercentage: Number(r.commissionPercentage),
      categoryId: r.categoryId || "",
      serviceType: r.serviceType || "",
      minAmount: r.minAmount != null ? String(r.minAmount) : "",
      maxAmount: r.maxAmount != null ? String(r.maxAmount) : "",
      effectiveFrom: r.effectiveFrom ? r.effectiveFrom.slice(0, 10) : "",
      effectiveUntil: r.effectiveUntil ? r.effectiveUntil.slice(0, 10) : "",
      status: r.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    });
    setShowForm(true);
  };

  const submit = async () => {
    setSubmitting(true);
    const payload: Record<string, unknown> = {
      commissionPercentage: Number(form.commissionPercentage),
      categoryId: form.categoryId || null,
      serviceType: form.serviceType || null,
      minAmount: form.minAmount ? Number(form.minAmount) : null,
      maxAmount: form.maxAmount ? Number(form.maxAmount) : null,
      status: form.status,
    };
    if (form.effectiveFrom) payload.effectiveFrom = new Date(form.effectiveFrom).toISOString();
    if (form.effectiveUntil) payload.effectiveUntil = new Date(form.effectiveUntil).toISOString();

    try {
      if (editing) {
        await admin.updateCommissionRule(editing, payload);
        toast.success("Rule updated");
      } else {
        await admin.createCommissionRule(payload);
        toast.success("Rule created");
      }
      setShowForm(false);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to save rule");
    } finally {
      setSubmitting(false);
    }
  };

  const isScheduled = (r: any) => r.effectiveFrom && new Date(r.effectiveFrom).getTime() > Date.now();

  const activeRules = rules.filter((r) => r.status === "ACTIVE" && !isScheduled(r));
  const scheduledRules = rules.filter((r) => isScheduled(r));
  const inactiveRules = rules.filter((r) => r.status === "INACTIVE" && !isScheduled(r));

  const catName = (id?: string | null) => cats.find((c) => c.id === id)?.name || "Global";

  const renderTable = (list: any[], emptyMsg: string) => (
    <div className="card p-0 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-200">
              <th className="table-header">Scope</th>
              <th className="table-header">Service Type</th>
              <th className="table-header">Rate</th>
              <th className="table-header">Amount Range</th>
              <th className="table-header">Effective</th>
              <th className="table-header">Status</th>
              <th className="table-header">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 ? (
              <tr><td colSpan={7}><Empty message={emptyMsg} icon="💰" /></td></tr>
            ) : (
              list.map((r) => (
                <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="table-cell font-medium">{r.category?.name || catName(r.categoryId)}</td>
                  <td className="table-cell">{r.serviceType || "All"}</td>
                  <td className="table-cell">{Number(r.commissionPercentage)}%</td>
                  <td className="table-cell text-gray-500">
                    {r.minAmount != null || r.maxAmount != null
                      ? `${r.minAmount != null ? formatCurrency(r.minAmount) : "₹0"} – ${r.maxAmount != null ? formatCurrency(r.maxAmount) : "∞"}`
                      : "Any"}
                  </td>
                  <td className="table-cell text-gray-500">
                    {formatDate(r.effectiveFrom)}{r.effectiveUntil ? ` – ${formatDate(r.effectiveUntil)}` : ""}
                  </td>
                  <td className="table-cell">
                    <span className={`badge ${statusBadgeClass(r.status)}`}>{r.status}</span>
                  </td>
                  <td className="table-cell">
                    <button onClick={() => openEdit(r)} className="text-primary-600 hover:text-primary-800 text-sm font-medium">
                      Edit
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  if (loading) return <Loading />;

  return (
    <div>
      <PageHeader
        title="Commission Rules"
        subtitle="Category, service-type and time-bound commission rates"
        actions={<button onClick={openCreate} className="btn-primary text-sm">Add Rule</button>}
      />

      <h3 className="text-sm font-semibold text-gray-700 mb-2">Active Rules</h3>
      {renderTable(activeRules, "No active rules")}

      <h3 className="text-sm font-semibold text-gray-700 mb-2 mt-6">Scheduled Rules</h3>
      {renderTable(scheduledRules, "No scheduled rules")}

      {inactiveRules.length > 0 && (
        <>
          <h3 className="text-sm font-semibold text-gray-700 mb-2 mt-6">Inactive Rules</h3>
          {renderTable(inactiveRules, "No inactive rules")}
        </>
      )}

      <Modal
        open={showForm}
        title={editing ? "Edit commission rule" : "New commission rule"}
        onClose={() => setShowForm(false)}
        footer={
          <>
            <button onClick={() => setShowForm(false)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={submit} className="btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : editing ? "Update" : "Create"}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Commission %</label>
            <input
              type="number"
              className="input-field"
              value={form.commissionPercentage}
              onChange={(e) => setForm({ ...form, commissionPercentage: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select className="input-field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as RuleForm["status"] })}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select className="input-field" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}>
              <option value="">Global (all categories)</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Service Type</label>
            <select className="input-field" value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value })}>
              {SERVICE_TYPES.map((t) => (
                <option key={t} value={t}>{t || "All types"}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Min Amount</label>
            <input type="number" className="input-field" value={form.minAmount} onChange={(e) => setForm({ ...form, minAmount: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Max Amount</label>
            <input type="number" className="input-field" value={form.maxAmount} onChange={(e) => setForm({ ...form, maxAmount: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Effective From</label>
            <input type="date" className="input-field" value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Effective Until</label>
            <input type="date" className="input-field" value={form.effectiveUntil} onChange={(e) => setForm({ ...form, effectiveUntil: e.target.value })} />
          </div>
        </div>
      </Modal>
    </div>
  );
}
