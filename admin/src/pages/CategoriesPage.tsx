import { useState, useEffect, useCallback } from "react";
import { categories as categoriesApi } from "../services/api";
import toast from "react-hot-toast";
import Modal from "../components/Modal";
import { Loading, Empty, PageHeader } from "../components/States";
import { statusBadgeClass } from "../utils/format";

interface CategoryForm {
  name: string;
  slug: string;
  icon: string;
  description: string;
  displayOrder: number;
  status: "ACTIVE" | "INACTIVE";
}

interface SubCategoryForm {
  name: string;
  slug: string;
  description: string;
  displayOrder: number;
  status: "ACTIVE" | "INACTIVE";
}

const emptyCategory: CategoryForm = {
  name: "",
  slug: "",
  icon: "",
  description: "",
  displayOrder: 0,
  status: "ACTIVE",
};

const emptySub: SubCategoryForm = {
  name: "",
  slug: "",
  description: "",
  displayOrder: 0,
  status: "ACTIVE",
};

/** Generate a URL-safe slug from a display name. */
function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export default function CategoriesPage() {
  const [cats, setCats] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // Category form modal state
  const [catModal, setCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [catForm, setCatForm] = useState<CategoryForm>(emptyCategory);
  const [catSlugTouched, setCatSlugTouched] = useState(false);

  // Sub-category form modal state
  const [subModal, setSubModal] = useState(false);
  const [subParent, setSubParent] = useState<any | null>(null);
  const [editingSub, setEditingSub] = useState<string | null>(null);
  const [subForm, setSubForm] = useState<SubCategoryForm>(emptySub);
  const [subSlugTouched, setSubSlugTouched] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await categoriesApi.getAll();
      setCats(res.data.data || []);
    } catch {
      toast.error("Failed to load categories");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // ---- Category CRUD ------------------------------------------------------
  const openCreateCat = () => {
    setEditingCat(null);
    setCatForm(emptyCategory);
    setCatSlugTouched(false);
    setCatModal(true);
  };

  const openEditCat = (c: any) => {
    setEditingCat(c.id);
    setCatForm({
      name: c.name || "",
      slug: c.slug || "",
      icon: c.icon || "",
      description: c.description || "",
      displayOrder: c.displayOrder ?? 0,
      status: c.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    });
    setCatSlugTouched(true);
    setCatModal(true);
  };

  const submitCat = async () => {
    if (!catForm.name.trim() || !catForm.slug.trim()) {
      toast.error("Name and slug are required");
      return;
    }
    setSubmitting(true);
    const payload = {
      name: catForm.name.trim(),
      slug: catForm.slug.trim(),
      icon: catForm.icon.trim() || undefined,
      description: catForm.description.trim() || undefined,
      displayOrder: Number(catForm.displayOrder) || 0,
      status: catForm.status,
    };
    try {
      if (editingCat) {
        await categoriesApi.update(editingCat, payload);
        toast.success("Category updated");
      } else {
        await categoriesApi.create(payload);
        toast.success("Category created");
      }
      setCatModal(false);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to save category");
    } finally {
      setSubmitting(false);
    }
  };

  const deleteCat = async (id: string) => {
    if (!confirm("Delete this category? This cannot be undone.")) return;
    try {
      await categoriesApi.delete(id);
      toast.success("Category deleted");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to delete");
    }
  };

  // ---- Sub-category CRUD --------------------------------------------------
  const openCreateSub = (parent: any) => {
    setSubParent(parent);
    setEditingSub(null);
    setSubForm(emptySub);
    setSubSlugTouched(false);
    setSubModal(true);
  };

  const openEditSub = (parent: any, sub: any) => {
    setSubParent(parent);
    setEditingSub(sub.id);
    setSubForm({
      name: sub.name || "",
      slug: sub.slug || "",
      description: sub.description || "",
      displayOrder: sub.displayOrder ?? 0,
      status: sub.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
    });
    setSubSlugTouched(true);
    setSubModal(true);
  };

  const submitSub = async () => {
    if (!subParent) return;
    if (!subForm.name.trim() || !subForm.slug.trim()) {
      toast.error("Name and slug are required");
      return;
    }
    setSubmitting(true);
    const payload = {
      name: subForm.name.trim(),
      slug: subForm.slug.trim(),
      description: subForm.description.trim() || undefined,
      displayOrder: Number(subForm.displayOrder) || 0,
      status: subForm.status,
    };
    try {
      if (editingSub) {
        await categoriesApi.updateSubCategory(subParent.id, editingSub, payload);
        toast.success("Sub-category updated");
      } else {
        await categoriesApi.createSubCategory(subParent.id, payload);
        toast.success("Sub-category created");
      }
      setSubModal(false);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to save sub-category");
    } finally {
      setSubmitting(false);
    }
  };

  const deleteSub = async (parentId: string, id: string) => {
    if (!confirm("Delete this sub-category?")) return;
    try {
      await categoriesApi.deleteSubCategory(parentId, id);
      toast.success("Sub-category deleted");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to delete");
    }
  };

  if (loading) return <Loading label="Loading categories..." />;

  return (
    <div>
      <PageHeader
        title="Categories"
        subtitle="Manage service categories and sub-categories"
        actions={<button onClick={openCreateCat} className="btn-primary text-sm">Add Category</button>}
      />

      {cats.length === 0 ? (
        <Empty message="No categories yet" icon="📂" />
      ) : (
        <div className="space-y-3">
          {cats.map((c) => {
            const subs = c.subCategories || [];
            const isOpen = expanded[c.id];
            return (
              <div key={c.id} className="card p-0 overflow-hidden">
                <div className="flex items-center gap-3 px-4 py-3">
                  <button
                    onClick={() => setExpanded((e) => ({ ...e, [c.id]: !e[c.id] }))}
                    className="text-gray-400 hover:text-gray-600 w-5 text-sm"
                    aria-label="Toggle sub-categories"
                  >
                    {subs.length > 0 ? (isOpen ? "▼" : "▶") : ""}
                  </button>
                  <span className="text-2xl">{c.icon || "📋"}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-gray-900">{c.name}</p>
                      <span className={`badge ${statusBadgeClass(c.status)}`}>{c.status}</span>
                    </div>
                    <p className="text-xs text-gray-500">
                      /{c.slug} · order {c.displayOrder ?? 0} ·{" "}
                      {c._count?.subCategories ?? subs.length} sub-categories ·{" "}
                      {c._count?.services ?? 0} services
                    </p>
                  </div>
                  <div className="flex gap-3 shrink-0">
                    <button onClick={() => openCreateSub(c)} className="text-primary-600 hover:text-primary-800 text-sm font-medium">
                      + Sub
                    </button>
                    <button onClick={() => openEditCat(c)} className="text-gray-600 hover:text-gray-900 text-sm font-medium">
                      Edit
                    </button>
                    <button onClick={() => deleteCat(c.id)} className="text-red-600 hover:text-red-800 text-sm font-medium">
                      Delete
                    </button>
                  </div>
                </div>

                {isOpen && subs.length > 0 && (
                  <div className="border-t border-gray-100 bg-gray-50">
                    {subs.map((s: any) => (
                      <div key={s.id} className="flex items-center gap-3 px-4 py-2 pl-14 border-b border-gray-100 last:border-b-0">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-gray-800">{s.name}</p>
                            <span className={`badge ${statusBadgeClass(s.status)}`}>{s.status}</span>
                          </div>
                          <p className="text-xs text-gray-500">/{s.slug} · order {s.displayOrder ?? 0}</p>
                        </div>
                        <div className="flex gap-3 shrink-0">
                          <button onClick={() => openEditSub(c, s)} className="text-gray-600 hover:text-gray-900 text-sm font-medium">
                            Edit
                          </button>
                          <button onClick={() => deleteSub(c.id, s.id)} className="text-red-600 hover:text-red-800 text-sm font-medium">
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Category modal */}
      <Modal
        open={catModal}
        title={editingCat ? "Edit category" : "New category"}
        onClose={() => setCatModal(false)}
        footer={
          <>
            <button onClick={() => setCatModal(false)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={submitCat} className="btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : editingCat ? "Update" : "Create"}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input
              className="input-field"
              value={catForm.name}
              onChange={(e) => {
                const name = e.target.value;
                setCatForm((f) => ({ ...f, name, slug: catSlugTouched ? f.slug : slugify(name) }));
              }}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Slug</label>
            <input
              className="input-field"
              value={catForm.slug}
              onChange={(e) => { setCatSlugTouched(true); setCatForm({ ...catForm, slug: e.target.value }); }}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Icon (emoji)</label>
            <input className="input-field" value={catForm.icon} onChange={(e) => setCatForm({ ...catForm, icon: e.target.value })} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Display Order</label>
            <input
              type="number"
              className="input-field"
              value={catForm.displayOrder}
              onChange={(e) => setCatForm({ ...catForm, displayOrder: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select className="input-field" value={catForm.status} onChange={(e) => setCatForm({ ...catForm, status: e.target.value as CategoryForm["status"] })}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea className="input-field" rows={2} value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} />
          </div>
        </div>
      </Modal>

      {/* Sub-category modal */}
      <Modal
        open={subModal}
        title={editingSub ? "Edit sub-category" : `New sub-category${subParent ? ` · ${subParent.name}` : ""}`}
        onClose={() => setSubModal(false)}
        footer={
          <>
            <button onClick={() => setSubModal(false)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={submitSub} className="btn-primary" disabled={submitting}>
              {submitting ? "Saving..." : editingSub ? "Update" : "Create"}
            </button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
            <input
              className="input-field"
              value={subForm.name}
              onChange={(e) => {
                const name = e.target.value;
                setSubForm((f) => ({ ...f, name, slug: subSlugTouched ? f.slug : slugify(name) }));
              }}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Slug</label>
            <input
              className="input-field"
              value={subForm.slug}
              onChange={(e) => { setSubSlugTouched(true); setSubForm({ ...subForm, slug: e.target.value }); }}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Display Order</label>
            <input
              type="number"
              className="input-field"
              value={subForm.displayOrder}
              onChange={(e) => setSubForm({ ...subForm, displayOrder: Number(e.target.value) })}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select className="input-field" value={subForm.status} onChange={(e) => setSubForm({ ...subForm, status: e.target.value as SubCategoryForm["status"] })}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <textarea className="input-field" rows={2} value={subForm.description} onChange={(e) => setSubForm({ ...subForm, description: e.target.value })} />
          </div>
        </div>
      </Modal>
    </div>
  );
}
