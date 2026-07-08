import { useState, useEffect, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import Modal from "../components/Modal";
import { Loading, Empty } from "../components/States";
import { formatCurrency, formatDate, statusBadgeClass } from "../utils/format";

export default function VendorDetailPage() {
  const { id } = useParams();
  const [vendor, setVendor] = useState<any>(null);
  const [listings, setListings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadVendor = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await admin.getVendor(id);
      setVendor(res.data.data);
      try {
        const lr = await admin.getVendorFeaturedListings(id);
        setListings(lr.data.data || []);
      } catch {
        setListings([]);
      }
    } catch {
      toast.error("Failed to load vendor details");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadVendor();
  }, [loadVendor]);

  const approve = async () => {
    if (!id) return;
    setSubmitting(true);
    try {
      await admin.approveVendor(id);
      toast.success("Vendor approved");
      loadVendor();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed");
    } finally {
      setSubmitting(false);
    }
  };

  const activate = async () => {
    if (!id) return;
    setSubmitting(true);
    try {
      await admin.activateVendor(id);
      toast.success("Vendor activated");
      loadVendor();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed");
    } finally {
      setSubmitting(false);
    }
  };

  const submitReject = async () => {
    if (!id || !reason.trim()) {
      toast.error("A reason is required");
      return;
    }
    setSubmitting(true);
    try {
      await admin.rejectVendor(id, reason.trim());
      toast.success("Vendor rejected");
      setRejectOpen(false);
      setReason("");
      loadVendor();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed");
    } finally {
      setSubmitting(false);
    }
  };

  const submitSuspend = async () => {
    if (!id) return;
    setSubmitting(true);
    try {
      await admin.suspendVendor(id, reason.trim() || undefined);
      toast.success("Vendor suspended");
      setSuspendOpen(false);
      setReason("");
      loadVendor();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed");
    } finally {
      setSubmitting(false);
    }
  };

  const cancelListing = async (listingId: string) => {
    try {
      await admin.updateFeaturedListingStatus(listingId, "CANCELLED");
      toast.success("Featured listing cancelled");
      loadVendor();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed");
    }
  };

  if (loading) return <Loading />;
  if (!vendor) return <Empty message="Vendor not found" icon="🏪" />;

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <Link to="/vendors" className="text-primary-600 hover:text-primary-800 text-sm">
          &larr; Back to Vendors
        </Link>
        <div className="flex gap-2 flex-wrap">
          {vendor.status === "PENDING" && (
            <>
              <button onClick={approve} className="btn-primary text-sm" disabled={submitting}>Approve</button>
              <button onClick={() => { setReason(""); setRejectOpen(true); }} className="btn-danger text-sm" disabled={submitting}>Reject</button>
            </>
          )}
          {vendor.status === "APPROVED" && (
            <button onClick={() => { setReason(""); setSuspendOpen(true); }} className="btn-danger text-sm" disabled={submitting}>Suspend</button>
          )}
          {vendor.status === "SUSPENDED" && (
            <button onClick={activate} className="btn-primary text-sm" disabled={submitting}>Activate</button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-900">{vendor.businessName}</h2>
              <span className={`badge ${statusBadgeClass(vendor.status)}`}>{vendor.status}</span>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <Detail label="Owner" value={vendor.user?.name} />
              <Detail label="Phone" value={vendor.user?.phone} />
              <Detail label="Email" value={vendor.user?.email} />
              <Detail label="GST" value={vendor.gstNumber} />
              <Detail label="PAN" value={vendor.panNumber} />
              <Detail label="Rating" value={vendor.rating ? `${Number(vendor.rating).toFixed(1)} ⭐` : "N/A"} />
              <Detail label="Total Bookings" value={String(vendor.totalBookings ?? vendor._count?.bookings ?? 0)} />
              <Detail label="Multi-service" value={vendor.multiServiceEnabled ? "Enabled" : "No"} />
            </div>
            {vendor.rejectionReason && (
              <div className="mt-4 bg-red-50 border border-red-100 rounded-lg p-3 text-sm text-red-700">
                <strong>Rejection reason:</strong> {vendor.rejectionReason}
              </div>
            )}
          </div>

          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Documents</h3>
            {vendor.documents?.length > 0 ? (
              <div className="space-y-2">
                {vendor.documents.map((doc: any) => (
                  <div key={doc.id || doc.type} className="flex items-center justify-between py-2 border-b border-gray-100">
                    <span className="text-sm font-medium">{doc.type}</span>
                    <div className="flex items-center gap-3">
                      {doc.url && (
                        <a href={doc.url} target="_blank" rel="noreferrer" className="text-primary-600 text-sm hover:underline">View</a>
                      )}
                      <span className={`badge ${doc.isVerified ? "badge-success" : "badge-warning"}`}>
                        {doc.isVerified ? "Verified" : "Pending"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 text-sm">No documents uploaded</p>
            )}
          </div>

          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Services ({vendor.services?.length || 0})</h3>
            {vendor.services?.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {vendor.services.map((svc: any) => (
                  <div key={svc.id} className="border border-gray-200 rounded-lg p-3">
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-sm">{svc.name}</p>
                      {svc.featured && <span className="badge badge-info">Featured</span>}
                    </div>
                    <p className="text-xs text-gray-500">{svc.category?.name || svc.serviceType}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 text-sm">No services added</p>
            )}
          </div>

          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Featured Listings</h3>
            {listings.length > 0 ? (
              <div className="space-y-2">
                {listings.map((l) => (
                  <div key={l.id} className="flex items-center justify-between py-2 border-b border-gray-100">
                    <div>
                      <p className="text-sm font-medium">{l.service?.name || "Service"}</p>
                      <p className="text-xs text-gray-500">
                        {formatDate(l.startDate)} – {formatDate(l.endDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`badge ${statusBadgeClass(l.status)}`}>{l.status}</span>
                      {l.status === "ACTIVE" && (
                        <button onClick={() => cancelListing(l.id)} className="text-red-600 hover:text-red-800 text-sm font-medium">
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 text-sm">No featured listings</p>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Branches</h3>
            {vendor.branches?.length > 0 ? (
              vendor.branches.map((b: any) => (
                <div key={b.id} className="mb-2 pb-2 border-b border-gray-100">
                  <p className="text-sm font-medium">{b.name}</p>
                  <p className="text-xs text-gray-500">{b.staff?.length || 0} staff</p>
                </div>
              ))
            ) : (
              <p className="text-gray-500 text-sm">No branches</p>
            )}
          </div>

          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Recent Settlements</h3>
            {vendor.settlements?.length > 0 ? (
              vendor.settlements.slice(0, 5).map((p: any) => (
                <div key={p.id} className="flex justify-between items-center py-2 border-b border-gray-100">
                  <span className="text-sm">{formatCurrency(p.netAmount ?? p.amount)}</span>
                  <span className={`badge ${statusBadgeClass(p.status)}`}>{p.status}</span>
                </div>
              ))
            ) : (
              <p className="text-gray-500 text-sm">No settlements yet</p>
            )}
          </div>

          <div className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Recent Bookings</h3>
            {vendor.bookings?.length > 0 ? (
              vendor.bookings.slice(0, 6).map((b: any) => (
                <Link key={b.id} to={`/bookings/${b.id}`} className="flex justify-between items-center py-2 border-b border-gray-100 hover:bg-gray-50">
                  <span className="text-sm font-medium text-primary-600">{b.bookingNumber}</span>
                  <span className={`badge ${statusBadgeClass(b.status)}`}>{b.status}</span>
                </Link>
              ))
            ) : (
              <p className="text-gray-500 text-sm">No bookings yet</p>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={rejectOpen}
        title="Reject vendor"
        onClose={() => setRejectOpen(false)}
        footer={
          <>
            <button onClick={() => setRejectOpen(false)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={submitReject} className="btn-danger" disabled={submitting}>
              {submitting ? "Rejecting..." : "Confirm Reject"}
            </button>
          </>
        }
      >
        <textarea className="input-field" rows={4} placeholder="Reason for rejection..." value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>

      <Modal
        open={suspendOpen}
        title="Suspend vendor"
        onClose={() => setSuspendOpen(false)}
        footer={
          <>
            <button onClick={() => setSuspendOpen(false)} className="btn-secondary" disabled={submitting}>Cancel</button>
            <button onClick={submitSuspend} className="btn-danger" disabled={submitting}>
              {submitting ? "Suspending..." : "Confirm Suspend"}
            </button>
          </>
        }
      >
        <textarea className="input-field" rows={3} placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>
    </div>
  );
}

function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <span className="text-gray-500">{label}</span>
      <p className="font-medium text-gray-900">{value || "N/A"}</p>
    </div>
  );
}
