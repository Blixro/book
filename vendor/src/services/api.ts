import axios from "axios";
import type { AxiosRequestConfig } from "axios";

// ---------------------------------------------------------------------------
// Axios instance
// ---------------------------------------------------------------------------
// The backend mounts the API under /api/v1 (a legacy /api prefix 308-redirects
// to /api/v1). We target /api/v1 directly to avoid redirect round-trips that
// can drop the Authorization header. Vite proxies /api -> the backend.
// ---------------------------------------------------------------------------

const api = axios.create({
  baseURL: "/api/v1",
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      localStorage.removeItem("refreshToken");
      if (!window.location.pathname.startsWith("/login")) {
        window.location.href = "/login";
      }
    }
    return Promise.reject(err);
  }
);

export default api;

/** Unwrap the standard `{ success, data }` envelope. */
export async function unwrap<T>(p: Promise<{ data: { data: T } }>): Promise<T> {
  const res = await p;
  return res.data.data;
}

/** Build a querystring from a params object, skipping null/undefined/"" values. */
export function qs(params: Record<string, unknown> = {}): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") sp.append(k, String(v));
  });
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// ---------------------------------------------------------------------------
// Auth (55.2)
// ---------------------------------------------------------------------------
export const authApi = {
  login: (payload: { phone?: string; email?: string; password: string }) =>
    api.post("/auth/login", payload),
  register: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role: "VENDOR";
  }) => api.post("/auth/register", payload),
  me: () => api.get("/auth/me"),
  logout: () => api.post("/auth/logout"),
};

// Backwards-compatible alias used by older code paths.
export const auth = {
  login: (phone: string, password: string) =>
    api.post("/auth/login", { phone, password }),
  getMe: () => api.get("/auth/me"),
};

// ---------------------------------------------------------------------------
// Vendor profile / branches / staff (55.x, 60)
// ---------------------------------------------------------------------------
export const vendorApi = {
  // 55.2 — register the authenticated user as a vendor (multipart: business
  // details + GST/PAN/license documents).
  register: (form: FormData) =>
    api.post("/vendors/register", form, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  getProfile: () => api.get("/vendors/profile"),
  // PUT /vendors/profile accepts multipart (optional document re-uploads).
  updateProfile: (form: FormData) =>
    api.put("/vendors/profile", form, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
  updateProfileJson: (data: Record<string, unknown>) =>
    api.put("/vendors/profile", data),

  requestMultiService: (note?: string) =>
    api.post("/vendors/services/request-multi-service", { note }),
  addServiceType: (businessType: string) =>
    api.post("/vendors/services/add-type", { businessType }),

  // Branches (60)
  getBranches: () => api.get("/vendors/branches"),
  createBranch: (data: Record<string, unknown>) =>
    api.post("/vendors/branches", data),
  updateBranch: (id: string, data: Record<string, unknown>) =>
    api.put(`/vendors/branches/${id}`, data),
  deleteBranch: (id: string) => api.delete(`/vendors/branches/${id}`),

  // Staff (60)
  getStaff: () => api.get("/vendors/staff"),
  createStaff: (data: Record<string, unknown>) =>
    api.post("/vendors/staff", data),
  updateStaff: (id: string, data: Record<string, unknown>) =>
    api.put(`/vendors/staff/${id}`, data),
  deleteStaff: (id: string) => api.delete(`/vendors/staff/${id}`),

  // Convenience used by the dashboard / bookings list.
  getBookings: () => api.get("/bookings/vendor-bookings"),
  updateBookingStatus: (id: string, status: string, note?: string) =>
    api.put(`/bookings/${id}/status`, { status, note }),
};

// ---------------------------------------------------------------------------
// Categories (used by the service creation wizard)
// ---------------------------------------------------------------------------
export const categoryApi = {
  list: (includeSubcategories = true) =>
    api.get(`/categories${qs({ includeSubcategories })}`),
  get: (id: string) => api.get(`/categories/${id}`),
  subcategories: (categoryId: string) =>
    api.get(`/categories/${categoryId}/subcategories`),
};

// ---------------------------------------------------------------------------
// Services + nested config (56.1, 56.2, 56.3)
// ---------------------------------------------------------------------------
export const serviceApi = {
  list: (params: Record<string, unknown> = {}) =>
    api.get(`/services${qs(params)}`),
  get: (id: string) => api.get(`/services/${id}`),
  create: (data: Record<string, unknown>) => api.post("/services", data),
  update: (id: string, data: Record<string, unknown>) =>
    api.put(`/services/${id}`, data),
  remove: (id: string) => api.delete(`/services/${id}`),

  setAmenities: (
    id: string,
    data: { amenities?: unknown[]; customAmenities?: unknown[] }
  ) => api.put(`/services/${id}/amenities`, data),
  setPolicies: (id: string, data: Record<string, unknown>) =>
    api.put(`/services/${id}/policies`, data),

  // Media (56.1 drag-drop uploads)
  uploadPhotos: (id: string, form: FormData) =>
    api.post(`/services/${id}/media/photos`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    }),
  deletePhoto: (id: string, photoId: string) =>
    api.delete(`/services/${id}/media/photos/${photoId}`),
  uploadVideos: (id: string, form: FormData) =>
    api.post(`/services/${id}/media/videos`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    }),

  // Hotel room types (56.2)
  listRoomTypes: (id: string) => api.get(`/services/${id}/room-types`),
  createRoomType: (id: string, data: Record<string, unknown>) =>
    api.post(`/services/${id}/room-types`, data),
  updateRoomType: (id: string, roomId: string, data: Record<string, unknown>) =>
    api.put(`/services/${id}/room-types/${roomId}`, data),
  deleteRoomType: (id: string, roomId: string) =>
    api.delete(`/services/${id}/room-types/${roomId}`),

  // Banquet halls (56.2)
  listBanquetHalls: (id: string) => api.get(`/services/${id}/banquet-halls`),
  createBanquetHall: (id: string, data: Record<string, unknown>) =>
    api.post(`/services/${id}/banquet-halls`, data),
  updateBanquetHall: (id: string, hallId: string, data: Record<string, unknown>) =>
    api.put(`/services/${id}/banquet-halls/${hallId}`, data),
  deleteBanquetHall: (id: string, hallId: string) =>
    api.delete(`/services/${id}/banquet-halls/${hallId}`),

  // Food menus (56.2)
  listFoodMenus: (id: string) => api.get(`/services/${id}/food-menus`),
  createFoodMenu: (id: string, data: Record<string, unknown>) =>
    api.post(`/services/${id}/food-menus`, data),
  updateFoodMenu: (id: string, menuId: string, data: Record<string, unknown>) =>
    api.put(`/services/${id}/food-menus/${menuId}`, data),
  deleteFoodMenu: (id: string, menuId: string) =>
    api.delete(`/services/${id}/food-menus/${menuId}`),

  // Decoration packages (56.2)
  listDecorationPackages: (id: string) =>
    api.get(`/services/${id}/decoration-packages`),
  createDecorationPackage: (id: string, data: Record<string, unknown>) =>
    api.post(`/services/${id}/decoration-packages`, data),
  updateDecorationPackage: (
    id: string,
    pkgId: string,
    data: Record<string, unknown>
  ) => api.put(`/services/${id}/decoration-packages/${pkgId}`, data),
  deleteDecorationPackage: (id: string, pkgId: string) =>
    api.delete(`/services/${id}/decoration-packages/${pkgId}`),
};

// ---------------------------------------------------------------------------
// Bookings (57.1, 57.2)
// ---------------------------------------------------------------------------
export const bookingApi = {
  vendorBookings: () => api.get("/bookings/vendor-bookings"),
  list: (params: Record<string, unknown> = {}) =>
    api.get(`/bookings${qs(params)}`),
  get: (id: string) => api.get(`/bookings/${id}`),
  history: (id: string) => api.get(`/bookings/${id}/history`),
  updateStatus: (id: string, status: string, note?: string) =>
    api.put(`/bookings/${id}/status`, { status, note }),
  accept: (id: string, note?: string) =>
    api.post(`/bookings/${id}/accept`, { note }),
  reject: (id: string, reason: string) =>
    api.post(`/bookings/${id}/reject`, { reason }),
};

// ---------------------------------------------------------------------------
// Quotes (58.1, 58.2, 58.3)
// ---------------------------------------------------------------------------
export const quoteApi = {
  listRequests: (params: Record<string, unknown> = {}) =>
    api.get(`/quotes/requests${qs(params)}`),
  getRequest: (id: string) => api.get(`/quotes/requests/${id}`),
  submitQuote: (id: string, data: Record<string, unknown>) =>
    api.post(`/quotes/requests/${id}/quote`, data),
  counter: (id: string, data: Record<string, unknown>) =>
    api.post(`/quotes/requests/${id}/counter`, data),
  accept: (id: string, data: Record<string, unknown> = {}) =>
    api.post(`/quotes/requests/${id}/accept`, data),
};

// ---------------------------------------------------------------------------
// Escrow / earnings / transactions (59.1, 59.3)
// ---------------------------------------------------------------------------
export const escrowApi = {
  wallet: () => api.get("/escrow/wallet"),
  transactions: (params: Record<string, unknown> = {}) =>
    api.get(`/escrow/transactions${qs(params)}`),
  bookingTimeline: (bookingId: string) =>
    api.get(`/escrow/transactions/booking/${bookingId}`),
  exportUrl: (params: Record<string, unknown> = {}) =>
    `/api/v1/escrow/transactions/export${qs({ ...params, format: "csv" })}`,
};

// ---------------------------------------------------------------------------
// Settlements (59.1 history, 59.2 request)
// ---------------------------------------------------------------------------
export const settlementApi = {
  preview: (params: Record<string, unknown> = {}) =>
    api.get(`/settlements/preview${qs(params)}`),
  request: (data: Record<string, unknown>) =>
    api.post("/settlements/request", data),
  list: (params: Record<string, unknown> = {}) =>
    api.get(`/settlements${qs(params)}`),
  get: (id: string) => api.get(`/settlements/${id}`),
  statement: (id: string) =>
    api.get(`/settlements/${id}/statement${qs({ format: "json" })}`),
};

// ---------------------------------------------------------------------------
// Availability calendar (60)
// ---------------------------------------------------------------------------
export const availabilityApi = {
  calendar: (serviceId: string, from: string, to: string) =>
    api.get(`/availability/services/${serviceId}/calendar${qs({ from, to })}`),
  listBlocks: (params: Record<string, unknown> = {}) =>
    api.get(`/availability/blocks${qs(params)}`),
  createBlock: (data: Record<string, unknown>) =>
    api.post("/availability/block", data),
  deleteBlock: (id: string) => api.delete(`/availability/block/${id}`),
};

// ---------------------------------------------------------------------------
// User notification preferences (60)
// ---------------------------------------------------------------------------
export const userApi = {
  getProfile: () => api.get("/users/profile"),
  getPreferences: () => api.get("/users/preferences"),
  updatePreferences: (data: Record<string, unknown>) =>
    api.put("/users/preferences", data),
};

// Generic helper so callers can issue arbitrary requests if needed.
export function request<T = unknown>(config: AxiosRequestConfig) {
  return api.request<T>(config);
}
