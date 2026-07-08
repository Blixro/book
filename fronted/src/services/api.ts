import axios, {
  AxiosError,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from "axios";
import type {
  ApiEnvelope,
  AuthResponse,
  AuthTokens,
  Booking,
  BookingHistoryEntry,
  Category,
  EscrowWallet,
  EscrowTransaction,
  NotificationItem,
  PackageQuote,
  Quote,
  QuoteRequest,
  Review,
  Service,
  SiteVisit,
  User,
  Vendor,
} from "../types";

// ---------------------------------------------------------------------------
// Token storage helpers
// ---------------------------------------------------------------------------
const ACCESS_TOKEN_KEY = "token";
const REFRESH_TOKEN_KEY = "refreshToken";
const USER_KEY = "user";

export const tokenStore = {
  getAccess: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  getUser: (): User | null => {
    const raw = localStorage.getItem(USER_KEY);
    try {
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  },
  set: (tokens: Partial<AuthTokens>, user?: User) => {
    if (tokens.accessToken) localStorage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
    if (tokens.refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clear: () => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },
};

// ---------------------------------------------------------------------------
// Axios instance (base URL aligned to backend /api/v1)
// ---------------------------------------------------------------------------
const api: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api/v1",
  headers: { "Content-Type": "application/json" },
  timeout: 30000,
});

// Attach the access token to every request.
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = tokenStore.getAccess();
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ---------------------------------------------------------------------------
// Response interceptor: transparent refresh-token rotation on 401.
// Concurrent requests that 401 are queued until the refresh resolves.
// ---------------------------------------------------------------------------
let isRefreshing = false;
let pendingQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

const flushQueue = (error: unknown, token: string | null) => {
  pendingQueue.forEach((p) => {
    if (token) p.resolve(token);
    else p.reject(error);
  });
  pendingQueue = [];
};

export const onUnauthorized: { handler: (() => void) | null } = { handler: null };

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined;

    const status = error.response?.status;
    const isAuthEndpoint =
      original?.url?.includes("/auth/login") ||
      original?.url?.includes("/auth/refresh") ||
      original?.url?.includes("/auth/register");

    if (status === 401 && original && !original._retry && !isAuthEndpoint) {
      const refreshToken = tokenStore.getRefresh();
      if (!refreshToken) {
        tokenStore.clear();
        onUnauthorized.handler?.();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        // Wait for the in-flight refresh, then retry.
        return new Promise((resolve, reject) => {
          pendingQueue.push({
            resolve: (token: string) => {
              original.headers = original.headers ?? {};
              original.headers.Authorization = `Bearer ${token}`;
              resolve(api(original));
            },
            reject,
          });
        });
      }

      original._retry = true;
      isRefreshing = true;
      try {
        const { data } = await axios.post<ApiEnvelope<AuthTokens>>(
          `${api.defaults.baseURL}/auth/refresh`,
          { refreshToken }
        );
        const tokens = data.data;
        tokenStore.set(tokens);
        flushQueue(null, tokens.accessToken);
        original.headers = original.headers ?? {};
        original.headers.Authorization = `Bearer ${tokens.accessToken}`;
        return api(original);
      } catch (refreshErr) {
        flushQueue(refreshErr, null);
        tokenStore.clear();
        onUnauthorized.handler?.();
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default api;

// Convenience: unwrap the `data` envelope.
const unwrap = <T>(p: Promise<{ data: ApiEnvelope<T> }>): Promise<T> =>
  p.then((r) => r.data.data);

// The backend stores Service pricing/amenities as JSON; the search engine
// returns a flattened document (priceMin, vendorName, image). The UI reads a
// flat `basePrice`, a `vendor` object and `media.photos`. This bridges both
// shapes so prices, vendor names and images render on every card.

/** Human-readable label for a backend FoodMenu.menuType enum value. */
function prettyMenuType(v: unknown): string | undefined {
  if (typeof v !== "string" || !v) return undefined;
  const map: Record<string, string> = {
    VEG: "Veg",
    NON_VEG: "Non-Veg",
    VEG_EGG: "Veg + Egg",
    PREMIUM_NON_VEG: "Premium Non-Veg",
    JAIN: "Jain",
    CHINESE: "Chinese",
    CONTINENTAL: "Continental",
  };
  return map[v] ?? v.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const num = (v: unknown): number | undefined => {
  if (v == null) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};

/** Pull a sensible price out of a RoomType.pricing JSON blob. */
function roomPrice(pricing: unknown): number {
  if (!pricing || typeof pricing !== "object") return 0;
  const p = pricing as Record<string, unknown>;
  return num(p.basePrice) ?? num(p.price) ?? num(p.startingPrice) ?? num(p.weekdayPrice) ?? 0;
}

/** Pull a max occupancy out of a RoomType.occupancy JSON blob. */
function roomCapacity(occupancy: unknown): number | undefined {
  if (!occupancy || typeof occupancy !== "object") return undefined;
  const o = occupancy as Record<string, unknown>;
  return num(o.maxOccupancy) ?? num(o.maxGuests) ?? num(o.adults) ?? num(o.baseOccupancy);
}

/** Build display pricing tiers (Per Plate Veg/Non-Veg, Hall Rent, Full
 *  Package) from banquet hall pricing blocks + the generic pricing JSON. */
function buildPriceTiers(raw: Record<string, unknown>): Array<{ id: string; name: string; price: number }> {
  const tiers: Array<{ id: string; name: string; price: number }> = [];
  const seen = new Set<string>();
  const add = (id: string, name: string, price: unknown) => {
    const n = num(price);
    if (n == null || n <= 0 || seen.has(name)) return;
    seen.add(name);
    tiers.push({ id, name, price: n });
  };

  const halls = Array.isArray(raw.banquetHalls) ? (raw.banquetHalls as Record<string, unknown>[]) : [];
  halls.forEach((h, i) => {
    const pr = (h.pricing as Record<string, unknown>) || {};
    add(`hall-${i}-veg`, "Per Plate (Veg)", pr.perPlateVeg);
    add(`hall-${i}-nonveg`, "Per Plate (Non-Veg)", pr.perPlateNonVeg);
    add(`hall-${i}-rent`, "Hall Rent", pr.hallRent);
    add(`hall-${i}-pkg`, "Full Package", pr.packagePrice);
  });

  // Generic pricing object fallback (non-banquet services).
  const p = raw.pricing;
  if (p && typeof p === "object" && !Array.isArray(p)) {
    const o = p as Record<string, unknown>;
    add("p-veg", "Per Plate (Veg)", o.perPlateVeg);
    add("p-nonveg", "Per Plate (Non-Veg)", o.perPlateNonVeg);
    add("p-rent", "Hall Rent", o.hallRent);
    add("p-pkg", "Full Package", o.packagePrice);
  }

  // Per-plate veg / non-veg from the food menus (catering & banquet).
  const menus = Array.isArray(raw.foodMenus) ? (raw.foodMenus as Record<string, unknown>[]) : [];
  menus.forEach((m, i) => {
    const t = String(m.menuType ?? "").toUpperCase();
    if (t === "NON_VEG") add(`fm-${i}`, "Per Plate (Non-Veg)", m.perPlatePrice);
    else if (t === "VEG") add(`fm-${i}`, "Per Plate (Veg)", m.perPlatePrice);
  });
  return tiers;
}

function normalizeService(s: Service): Service {
  if (!s || typeof s !== "object") return s;
  const raw = s as unknown as Record<string, unknown>;

  // basePrice from pricing JSON or the search document's priceMin.
  if (raw.basePrice == null) {
    const p = raw.pricing as Record<string, unknown> | unknown[] | undefined;
    let bp: unknown;
    if (Array.isArray(p)) {
      bp = (p[0] as { price?: unknown } | undefined)?.price;
    } else if (p && typeof p === "object") {
      const o = p as Record<string, unknown>;
      bp = o.basePrice ?? o.startingPrice ?? o.price ?? o.perPlatePrice;
    }
    if (bp == null) bp = raw.priceMin;
    if (bp != null) raw.basePrice = Number(bp);
  }

  // vendor object from the search document's flat vendorName / city.
  if (!raw.vendor && raw.vendorName) {
    raw.vendor = { businessName: raw.vendorName, city: raw.city ?? null };
  }

  // For the detail response, derive vendor.city from its businessAddress JSON.
  if (raw.vendor && typeof raw.vendor === "object") {
    const v = raw.vendor as Record<string, unknown>;
    if (!v.city && v.businessAddress && typeof v.businessAddress === "object") {
      const addr = v.businessAddress as Record<string, unknown>;
      if (typeof addr.city === "string") v.city = addr.city;
    }
  }

  // media.photos from the search document's flat image URL.
  if (!raw.media && typeof raw.image === "string" && raw.image) {
    raw.media = {
      photos: [{ id: "main", url: raw.image, thumbnail: raw.image, category: "MAIN" }],
    };
  }

  // ---- Detail-response relation normalisation -----------------------------
  // Food menus: expose a readable `type` from the backend `menuType` enum and
  // coerce the per-plate price to a number.
  if (Array.isArray(raw.foodMenus)) {
    raw.foodMenus = (raw.foodMenus as Record<string, unknown>[]).map((m) => ({
      ...m,
      type: m.type ?? prettyMenuType(m.menuType),
      perPlatePrice: num(m.perPlatePrice) ?? 0,
    }));
  }

  // Room types: derive a flat `price` (from the pricing JSON) and `capacity`
  // (from the occupancy JSON) the cards/booking UI expect.
  if (Array.isArray(raw.roomTypes)) {
    raw.roomTypes = (raw.roomTypes as Record<string, unknown>[]).map((r) => ({
      ...r,
      price: num(r.price) ?? roomPrice(r.pricing),
      capacity: r.capacity != null ? num(r.capacity) : roomCapacity(r.occupancy),
    }));
    // The booking page reads `rooms`; alias it to the normalised room types.
    if (!raw.rooms) raw.rooms = raw.roomTypes;
  }

  // Decoration packages: coerce price to a number.
  if (Array.isArray(raw.decorationPackages)) {
    raw.decorationPackages = (raw.decorationPackages as Record<string, unknown>[]).map((d) => ({
      ...d,
      price: num(d.price) ?? 0,
    }));
  }

  // Build display pricing tiers (Per Plate Veg/Non-Veg, Hall Rent, Full
  // Package) for the detail page pricing block.
  raw.priceTiers = buildPriceTiers(raw);

  return s;
}

// ---------------------------------------------------------------------------
// Auth (50.2)
// ---------------------------------------------------------------------------
export const authApi = {
  login: (payload: { email?: string; phone?: string; password: string }) =>
    unwrap<AuthResponse>(api.post("/auth/login", payload)),
  register: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
    role?: string;
  }) => unwrap<AuthResponse>(api.post("/auth/register", payload)),
  sendOtp: (phone: string) =>
    api.post<ApiEnvelope<{ otp?: string }>>("/auth/send-otp", { phone }).then((r) => r.data),
  verifyOtp: (phone: string, otp: string) =>
    unwrap<AuthResponse>(api.post("/auth/verify-otp", { phone, otp })),
  refresh: (refreshToken: string) =>
    unwrap<AuthTokens>(api.post("/auth/refresh", { refreshToken })),
  logout: () => api.post("/auth/logout"),
  me: () => unwrap<User>(api.get("/auth/me")),
  forgotPassword: (email: string) => api.post("/auth/forgot-password", { email }),
  resetPassword: (token: string, password: string) =>
    api.post("/auth/reset-password", { token, password }),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post("/auth/change-password", { currentPassword, newPassword }),
  verifyEmail: (token: string) => api.post("/auth/verify-email", { token }),
};

// ---------------------------------------------------------------------------
// Categories & Search (51.1, 51.2)
// ---------------------------------------------------------------------------
export const categoriesApi = {
  getAll: (params?: Record<string, unknown>) =>
    unwrap<Category[]>(api.get("/categories", { params })),
  getById: (id: string) => unwrap<Category>(api.get(`/categories/${id}`)),
  getSubcategories: (categoryId: string) =>
    unwrap<Category[]>(api.get(`/categories/${categoryId}/subcategories`)),
};

export interface SearchServicesParams {
  query?: string;
  categoryId?: string;
  subCategoryId?: string;
  serviceType?: string;
  city?: string;
  date?: string;
  minPrice?: number;
  maxPrice?: number;
  amenities?: string[];
  minRating?: number;
  featuredOnly?: boolean;
  sort?: string;
  page?: number;
  limit?: number;
}

export interface SearchResult {
  results: Service[];
  total: number;
  page: number;
  limit: number;
  facets?: {
    categories?: Array<{ key: string; label?: string; count: number }>;
    priceRanges?: Array<{ key: string; count: number }>;
    ratings?: Array<{ key: string; count: number }>;
    amenities?: Array<{ key: string; count: number }>;
  };
}

export const searchApi = {
  services: (payload: SearchServicesParams) =>
    api.post<ApiEnvelope<SearchResult>>("/search/services", payload).then((r) => {
      const data = r.data.data;
      return { ...data, results: (data.results ?? []).map(normalizeService) };
    }),
  suggestions: (q: string, city?: string) =>
    api
      .get<ApiEnvelope<Array<{ value: string; type?: string }>>>("/search/suggestions", {
        params: { q, city },
      })
      .then((r) => r.data.data),
  locations: (q: string) =>
    api
      .get<ApiEnvelope<Array<{ description: string; placeId?: string }>>>("/search/locations", {
        params: { q },
      })
      .then((r) => r.data.data),
  categories: () => unwrap<Category[]>(api.get("/search/categories")),
};

// ---------------------------------------------------------------------------
// Vendors & Services (51.3)
// ---------------------------------------------------------------------------
export const vendorsApi = {
  getAll: (params?: Record<string, unknown>) =>
    unwrap<Vendor[]>(api.get("/vendors", { params })),
  getById: (id: string) => unwrap<Vendor>(api.get(`/vendors/${id}`)),
  getServices: (id: string) =>
    unwrap<Service[]>(api.get(`/vendors/${id}/services`)).then((list) =>
      (list ?? []).map(normalizeService)
    ),
  getReviews: (id: string, params?: Record<string, unknown>) =>
    unwrap<Review[]>(api.get(`/vendors/${id}/reviews`, { params })),
};

export const servicesApi = {
  getById: (id: string) => unwrap<Service>(api.get(`/services/${id}`)).then(normalizeService),
  getReviews: (id: string, params?: Record<string, unknown>) =>
    unwrap<Review[]>(api.get(`/services/${id}/reviews`, { params })),
};

export const availabilityApi = {
  calendar: (serviceId: string, params: { from?: string; to?: string }) =>
    api.get(`/availability/services/${serviceId}/calendar`, { params }).then((r) => r.data.data),
  check: (payload: Record<string, unknown>) =>
    api.post("/availability/check", payload).then((r) => r.data.data),
};

// ---------------------------------------------------------------------------
// Bookings (52.1, 52.3)
// ---------------------------------------------------------------------------
export interface CreateBookingPayload {
  vendorId: string;
  serviceId: string;
  bookingType: "INSTANT" | "REQUEST" | "QUOTE_BASED" | "PACKAGE";
  eventType?: string;
  eventDate: string;
  eventTime?: string;
  guestCount?: number;
  baseAmount?: number;
  discountAmount?: number;
  taxPercent?: number;
  platformFeePercent?: number;
  paymentMethod?: string;
  specialRequests?: string;
  customizations?: Record<string, unknown>;
}

export const bookingsApi = {
  checkAvailability: (payload: Record<string, unknown>) =>
    api.post("/bookings/check-availability", payload).then((r) => r.data.data),
  create: (payload: CreateBookingPayload) => unwrap<Booking>(api.post("/bookings", payload)),
  getMyBookings: (params?: Record<string, unknown>) =>
    unwrap<Booking[]>(api.get("/bookings/my-bookings", { params })),
  getById: (id: string) => unwrap<Booking>(api.get(`/bookings/${id}`)),
  getHistory: (id: string) =>
    unwrap<BookingHistoryEntry[]>(api.get(`/bookings/${id}/history`)),
  cancel: (id: string, reason: string) =>
    unwrap<Booking>(api.post(`/bookings/${id}/cancel`, { reason })),
  modify: (id: string, payload: Record<string, unknown>) =>
    unwrap<Booking>(api.put(`/bookings/${id}/modify`, payload)),
};

// ---------------------------------------------------------------------------
// Payments (52.2)
// ---------------------------------------------------------------------------
export interface CreateOrderResponse {
  paymentId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  keyId: string;
  bookingNumber?: string;
}

export const paymentsApi = {
  createOrder: (payload: { bookingId: string; milestoneId: string; currency?: string }) =>
    unwrap<CreateOrderResponse>(api.post("/payments/create-order", payload)),
  verify: (payload: {
    paymentId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) => unwrap<{ status: string; booking?: Booking }>(api.post("/payments/verify", payload)),
  list: (params?: Record<string, unknown>) => api.get("/payments", { params }).then((r) => r.data.data),
  getById: (id: string) => api.get(`/payments/${id}`).then((r) => r.data.data),
};

// ---------------------------------------------------------------------------
// Quotes (53.1)
// ---------------------------------------------------------------------------
export const quotesApi = {
  request: (payload: {
    vendorId: string;
    serviceId: string;
    eventType?: string;
    eventDate: string;
    guestCount?: number;
    budget?: number;
    requirements?: string;
  }) => unwrap<QuoteRequest>(api.post("/quotes/request", payload)),
  list: (params?: Record<string, unknown>) =>
    unwrap<QuoteRequest[]>(api.get("/quotes/requests", { params })),
  getById: (id: string) => unwrap<QuoteRequest>(api.get(`/quotes/requests/${id}`)),
  counter: (
    id: string,
    payload: {
      items: Array<{ name: string; description?: string; quantity: number; unitPrice: number }>;
      discount?: number;
      taxPercent?: number;
      notes?: string;
      validityDays?: number;
    }
  ) => unwrap<Quote>(api.post(`/quotes/requests/${id}/counter`, payload)),
  accept: (id: string, payload?: { quoteId?: string; paymentMethod?: string; specialRequests?: string }) =>
    unwrap<{ booking: Booking }>(api.post(`/quotes/requests/${id}/accept`, payload ?? {})),
};

// ---------------------------------------------------------------------------
// Site Visits (53.2)
// ---------------------------------------------------------------------------
export const siteVisitsApi = {
  request: (payload: {
    serviceId: string;
    preferredSlots: Array<{ date: string; timeRange: string }>;
    purpose?: string;
    requirements?: string;
    guestCount?: number;
    contact?: { name?: string; phone?: string };
  }) => unwrap<SiteVisit>(api.post("/site-visits", payload)),
  myVisits: () => unwrap<SiteVisit[]>(api.get("/site-visits/my-visits")),
  getById: (id: string) => unwrap<SiteVisit>(api.get(`/site-visits/${id}`)),
  feedback: (
    id: string,
    payload: { rating: number; comment?: string; interestedInBooking: boolean }
  ) => unwrap<SiteVisit>(api.post(`/site-visits/${id}/feedback`, payload)),
};

// ---------------------------------------------------------------------------
// Reviews (53.3)
// ---------------------------------------------------------------------------
export const reviewsApi = {
  create: (payload: {
    bookingId: string;
    rating: number;
    categoryRatings?: Record<string, number>;
    comment?: string;
    photos?: string[];
  }) => unwrap<Review>(api.post("/reviews", payload)),
  markHelpful: (id: string) =>
    unwrap<{ helpfulCount: number }>(api.post(`/reviews/${id}/helpful`, {})),
  flag: (id: string, reason: string) => api.post(`/reviews/${id}/flag`, { reason }),
};

// ---------------------------------------------------------------------------
// Packages (53.4)
// ---------------------------------------------------------------------------
export const packagesApi = {
  list: (params?: Record<string, unknown>) => api.get("/packages", { params }).then((r) => r.data.data),
  getById: (id: string) => api.get(`/packages/${id}`).then((r) => r.data.data),
  buildCustom: (payload: {
    name?: string;
    description?: string;
    services: Array<{ serviceId: string; serviceName?: string; amount: number; vendorId?: string }>;
    eventDate: string;
    guestCount?: number;
    persist?: boolean;
  }) => unwrap<PackageQuote & { id?: string }>(api.post("/packages/custom", payload)),
  book: (id: string, payload: Record<string, unknown>) =>
    unwrap<Booking>(api.post(`/packages/${id}/book`, payload)),
};

// ---------------------------------------------------------------------------
// Notifications & Escrow (50.3 dashboard)
// ---------------------------------------------------------------------------
export const notificationsApi = {
  list: (params?: Record<string, unknown>) =>
    api
      .get<ApiEnvelope<{ notifications: NotificationItem[]; unreadCount: number }>>(
        "/notifications",
        { params }
      )
      .then((r) => r.data.data),
  unreadCount: () =>
    api
      .get<ApiEnvelope<{ count: number }>>("/notifications/unread-count")
      .then((r) => r.data.data.count),
  markRead: (id: string) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put("/notifications/read-all"),
};

export const escrowApi = {
  wallet: () => unwrap<EscrowWallet>(api.get("/escrow/wallet")),
  transactions: (params?: Record<string, unknown>) =>
    unwrap<EscrowTransaction[]>(api.get("/escrow/transactions", { params })),
};

// ---------------------------------------------------------------------------
// Referral (17.1, 17.2)
// ---------------------------------------------------------------------------
export interface ReferralReward {
  percentage: number;
  maxAmount: number;
  description: string;
}
export interface ReferralRow {
  id: string;
  referee: { id: string; name: string } | null;
  status: string;
  rewardAmount: number;
  rewardCredited: boolean;
  bookingId: string | null;
  createdAt: string;
}
export interface ReferralDashboard {
  code: string;
  summary: { totalReferred: number; completed: number; pending: number; totalEarned: number };
  referrals: ReferralRow[];
}

export const referralsApi = {
  getCode: () =>
    unwrap<{ code: string; reward: ReferralReward }>(api.get("/referrals/code")),
  getDashboard: () => unwrap<ReferralDashboard>(api.get("/referrals")),
  apply: (code: string) => api.post("/referrals/apply", { code }),
};

// ---------------------------------------------------------------------------
// Support tickets (19.7)
// ---------------------------------------------------------------------------
export interface SupportMessage {
  id: string;
  senderId: string;
  senderRole: string;
  message: string;
  createdAt: string;
}
export interface SupportTicket {
  id: string;
  ticketNumber: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  messages?: SupportMessage[];
}

export const supportApi = {
  createTicket: (data: {
    subject: string;
    description: string;
    category: string;
    priority: string;
    bookingId?: string;
  }) => unwrap<SupportTicket>(api.post("/support/tickets", data)),
  listTickets: (params?: Record<string, unknown>) =>
    api.get("/support/tickets", { params }).then((r) => r.data.data),
  getTicket: (id: string) => unwrap<SupportTicket>(api.get(`/support/tickets/${id}`)),
  reply: (id: string, message: string) =>
    api.post(`/support/tickets/${id}/messages`, { message }),
};

// ---------------------------------------------------------------------------
// In-app chat (booking-scoped) (18.2)
// ---------------------------------------------------------------------------
export interface ChatMessage {
  id: string;
  senderId: string;
  senderRole: string;
  message: string;
  attachments?: string[];
  createdAt: string;
  readAt?: string | null;
}

export const chatApi = {
  room: (bookingId: string) =>
    api.get(`/chat/bookings/${bookingId}`).then((r) => r.data.data),
  messages: (bookingId: string, params?: { limit?: number; before?: string }) =>
    api.get(`/chat/bookings/${bookingId}/messages`, { params }).then((r) => r.data.data as ChatMessage[]),
  send: (bookingId: string, message: string) =>
    unwrap<ChatMessage>(api.post(`/chat/bookings/${bookingId}/messages`, { message, attachments: [] })),
  markRead: (bookingId: string) => api.post(`/chat/bookings/${bookingId}/read`),
};

// ---------------------------------------------------------------------------
// User profile, preferences & addresses (19.1, 19.5, 19.6)
// ---------------------------------------------------------------------------
export interface UserAddress {
  id: string;
  label?: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  landmark?: string;
  latitude?: number;
  longitude?: number;
  isDefault: boolean;
}

export interface NotificationChannelToggles {
  IN_APP?: boolean;
  EMAIL?: boolean;
  SMS?: boolean;
  PUSH?: boolean;
  WHATSAPP?: boolean;
}

export interface UserPreferences {
  language: string;
  currency: string;
  notifications: {
    channels: NotificationChannelToggles;
    types: Record<string, NotificationChannelToggles>;
  };
}

export const usersApi = {
  getProfile: () =>
    unwrap<User & { _count?: { bookings?: number; reviews?: number } }>(
      api.get("/users/profile")
    ),
  updateProfile: (payload: { name?: string; email?: string; phone?: string }) =>
    unwrap<User>(api.put("/users/profile", payload)),
  changePassword: (currentPassword: string, newPassword: string) =>
    api.post("/users/profile/change-password", { currentPassword, newPassword }),
  deactivate: () => api.post("/users/profile/deactivate"),
  getPreferences: () => unwrap<UserPreferences>(api.get("/users/preferences")),
  updatePreferences: (payload: Partial<UserPreferences>) =>
    unwrap<UserPreferences>(api.put("/users/preferences", payload)),
  getAddresses: () => unwrap<UserAddress[]>(api.get("/users/addresses")),
  addAddress: (payload: Omit<UserAddress, "id" | "isDefault"> & { isDefault?: boolean }) =>
    unwrap<UserAddress>(api.post("/users/addresses", payload)),
  updateAddress: (id: string, payload: Partial<UserAddress>) =>
    unwrap<UserAddress>(api.put(`/users/addresses/${id}`, payload)),
  deleteAddress: (id: string) => api.delete(`/users/addresses/${id}`),
};
