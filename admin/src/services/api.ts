import axios from "axios";

// All backend routes live under /api/v1. The Vite dev server proxies /api to
// the backend (see vite.config.ts), and the backend 308-redirects bare /api
// requests to /api/v1, so we target /api/v1 directly to avoid the redirect.
const api = axios.create({
  baseURL: "/api/v1",
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  }
);

export default api;

export const auth = {
  login: (phone: string, password: string) =>
    api.post("/auth/login", { phone, password }),
  register: (data: unknown) => api.post("/auth/register", data),
  getMe: () => api.get("/auth/me"),
};

export interface ListParams {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  role?: string;
  startDate?: string;
  endDate?: string;
  [key: string]: unknown;
}

export const admin = {
  // ---- Dashboard ----------------------------------------------------------
  getDashboard: () => api.get("/admin/dashboard"),

  // ---- Vendors ------------------------------------------------------------
  getVendors: (params?: ListParams) => api.get("/admin/vendors", { params }),
  getPendingVendors: (params?: ListParams) =>
    api.get("/admin/vendors/pending", { params }),
  getVendor: (id: string) => api.get(`/admin/vendors/${id}`),
  approveVendor: (id: string) => api.put(`/admin/vendors/${id}/approve`),
  rejectVendor: (id: string, reason: string) =>
    api.put(`/admin/vendors/${id}/reject`, { reason }),
  suspendVendor: (id: string, reason?: string) =>
    api.put(`/admin/vendors/${id}/suspend`, { reason }),
  activateVendor: (id: string) => api.put(`/admin/vendors/${id}/activate`),
  // Generic status fallback (PENDING/APPROVED/SUSPENDED/REJECTED).
  updateVendorStatus: (id: string, status: string) =>
    api.put(`/admin/vendors/${id}/status`, { status }),
  getVendorFeaturedListings: (id: string) =>
    api.get(`/admin/vendors/${id}/featured-listings`),
  updateFeaturedListingStatus: (id: string, status: string) =>
    api.put(`/admin/featured-listings/${id}/status`, { status }),

  // ---- Users --------------------------------------------------------------
  getUsers: (params?: ListParams) => api.get("/admin/users", { params }),
  blockUser: (id: string, reason?: string) =>
    api.put(`/admin/users/${id}/block`, { reason }),
  unblockUser: (id: string) => api.put(`/admin/users/${id}/unblock`),
  updateUserStatus: (id: string, status: string) =>
    api.put(`/admin/users/${id}/status`, { status }),

  // ---- Bookings -----------------------------------------------------------
  getBookings: (params?: ListParams) => api.get("/admin/bookings", { params }),
  getBooking: (id: string) => api.get(`/bookings/${id}`),
  getBookingHistory: (id: string) => api.get(`/bookings/${id}/history`),

  // ---- Disputes -----------------------------------------------------------
  getDisputes: (params?: ListParams) => api.get("/admin/disputes", { params }),
  getDispute: (id: string) => api.get(`/admin/disputes/${id}`),
  resolveDispute: (
    id: string,
    data: { resolution: "REFUND_USER" | "RELEASE_VENDOR"; refundAmount?: number; note?: string }
  ) => api.post(`/admin/disputes/${id}/resolve`, data),

  // ---- Payments -----------------------------------------------------------
  getPayments: () => api.get("/admin/payments"),

  // ---- Settlements / Payouts ---------------------------------------------
  getPayouts: () => api.get("/admin/payouts"),
  processPayout: (id: string, transferReference?: string) =>
    api.put(`/admin/payouts/${id}/process`, { transferReference }),
  getSettlements: (params?: ListParams) =>
    api.get("/admin/settlements", { params }),
  getSettlement: (id: string) => api.get(`/admin/settlements/${id}`),
  processSettlement: (id: string, transferReference?: string) =>
    api.put(`/admin/settlements/${id}/process`, { transferReference }),
  rejectSettlement: (id: string, reason: string) =>
    api.put(`/admin/settlements/${id}/reject`, { reason }),

  // ---- Escrow -------------------------------------------------------------
  getBookingEscrowTransactions: (bookingId: string) =>
    api.get(`/escrow/transactions/booking/${bookingId}`),
  releaseEscrowMilestone: (milestoneId: string, commissionPercentageOverride?: number) =>
    api.post("/escrow/release", { milestoneId, commissionPercentageOverride }),
  refundEscrow: (bookingId: string, reason: string, amountOverride?: number) =>
    api.post("/escrow/refund", { bookingId, reason, amountOverride }),

  // ---- Commissions --------------------------------------------------------
  getCommissions: () => api.get("/admin/commissions"),
  createCommission: (data: unknown) => api.post("/admin/commissions", data),
  updateCommission: (id: string, data: unknown) =>
    api.put(`/admin/commissions/${id}`, data),
  // Validated, time-bound commission rules (category / service-type scoped).
  getCommissionRules: (params?: ListParams) =>
    api.get("/admin/commission-rules", { params }),
  createCommissionRule: (data: unknown) =>
    api.post("/admin/commission-rules", data),
  updateCommissionRule: (id: string, data: unknown) =>
    api.put(`/admin/commission-rules/${id}`, data),

  // ---- Reviews moderation -------------------------------------------------
  getReviews: (params?: ListParams) => api.get("/admin/reviews", { params }),
  moderateReview: (id: string, status: string, moderationNote?: string) =>
    api.put(`/admin/reviews/${id}/moderate`, { status, moderationNote }),
  updateReview: (id: string, data: unknown) =>
    api.put(`/admin/reviews/${id}`, data),
  deleteReview: (id: string) => api.delete(`/admin/reviews/${id}`),

  // ---- Support tickets ----------------------------------------------------
  getTickets: (params?: ListParams) => api.get("/support/admin/tickets", { params }),
  getTicket: (id: string) => api.get(`/support/tickets/${id}`),
  assignTicket: (id: string, assignedTo: string | null) =>
    api.put(`/support/tickets/${id}/assign`, { assignedTo }),
  updateTicketStatus: (id: string, status: string, note?: string) =>
    api.put(`/support/tickets/${id}/status`, { status, note }),
  replyTicket: (id: string, message: string) =>
    api.post(`/support/tickets/${id}/messages`, { message }),

  // ---- Settings -----------------------------------------------------------
  getSettings: () => api.get("/admin/settings"),
  updateSetting: (key: string, value: string) =>
    api.put(`/admin/settings/${key}`, { value }),

  // ---- Reports / Analytics ------------------------------------------------
  getReports: (params?: ListParams) =>
    api.get("/admin/reports/summary", { params }),
  getRevenueReport: (params?: ListParams) =>
    api.get("/admin/reports/revenue", { params }),
  getVendorReport: (params?: ListParams) =>
    api.get("/admin/reports/vendors", { params }),
  getAuditLogs: () => api.get("/admin/audit-logs"),
};

export const categories = {
  // Public read endpoints (mounted at /categories). Include sub-categories so
  // the admin tree can render them inline.
  getAll: () => api.get("/categories", { params: { includeSubcategories: true } }),
  getById: (id: string) => api.get(`/categories/${id}`),

  // Admin write endpoints live under /categories/admin/categories.
  create: (data: unknown) => api.post("/categories/admin/categories", data),
  update: (id: string, data: unknown) =>
    api.put(`/categories/admin/categories/${id}`, data),
  delete: (id: string) => api.delete(`/categories/admin/categories/${id}`),

  // Sub-category management (scoped to a parent category).
  getSubCategories: (categoryId: string) =>
    api.get(`/categories/${categoryId}/subcategories`),
  createSubCategory: (categoryId: string, data: unknown) =>
    api.post(`/categories/admin/categories/${categoryId}/subcategories`, data),
  updateSubCategory: (categoryId: string, id: string, data: unknown) =>
    api.put(`/categories/admin/categories/${categoryId}/subcategories/${id}`, data),
  deleteSubCategory: (categoryId: string, id: string) =>
    api.delete(`/categories/admin/categories/${categoryId}/subcategories/${id}`),
};

export const vendors = {
  getAll: (params?: ListParams) => api.get("/vendors", { params }),
  getById: (id: string) => api.get(`/vendors/${id}`),
  getServices: (id: string) => api.get(`/vendors/${id}/services`),
  getReviews: (id: string) => api.get(`/vendors/${id}/reviews`),
  updateProfile: (data: unknown) => api.put("/vendors/profile", data),
};
