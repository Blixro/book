// Shared domain types for the ApnaDemand user web app.
// These mirror the backend Prisma models / API responses (see backend/src).

export type UserRole = "USER" | "VENDOR" | "ADMIN" | "SUB_ADMIN";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  emailVerified: boolean;
  phoneVerified: boolean;
  profilePicture?: string | null;
  createdAt?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse extends AuthTokens {
  user: User;
}

/** Generic envelope used by the backend for all responses. */
export interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages?: number;
}

export type ServiceType =
  | "HOTEL"
  | "BANQUET_HALL"
  | "SALON"
  | "TENT_HOUSE"
  | "PHOTOGRAPHY"
  | "CATERING"
  | "DJ_MUSIC";

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  subCategories?: SubCategory[];
  _count?: { services?: number };
}

export interface SubCategory {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
}

export interface ServicePhoto {
  id: string;
  url: string;
  thumbnail?: string;
  category?: string;
  caption?: string;
  order?: number;
}

/** A vendor's published package (tier) shown on the service detail page. */
export interface VendorPackageItem {
  id: string;
  name: string;
  tier?: string | null;
  description?: string | null;
  price: number | string;
  priceUnit?: string;
  inclusions?: Array<{ item: string; detail?: string }>;
  status?: string;
}

export interface Service {
  id: string;
  vendorId: string;
  serviceType: ServiceType;
  name: string;
  description?: string;
  basePrice?: number;
  discountedPrice?: number;
  capacity?: number;
  featured?: boolean;
  rating?: number;
  reviewCount?: number;
  category?: Category;
  pricingInfo?: Record<string, unknown>;
  media?: {
    photos?: ServicePhoto[];
    videos?: { id: string; url: string }[];
    virtualTours?: { id: string; url: string; type?: string }[];
  };
  amenities?: Array<{ id?: string; name: string; available?: boolean }>;
  policies?: Record<string, unknown>;
  pricing?: Array<{ id: string; name: string; price: number }>;
  vendor?: Vendor;
  // Optional service-type specific customization options.
  rooms?: RoomTypeOption[];
  roomTypes?: RoomTypeOption[];
  foodMenus?: FoodMenuOption[];
  decorationPackages?: DecorationPackageOption[];
  banquetHalls?: BanquetHallOption[];
  priceTiers?: Array<{ id: string; name: string; price: number }>;
  vendorPackages?: VendorPackageItem[];
}

/** Lightweight room-type option used by the booking customization UI (52.1). */
export interface RoomTypeOption {
  id: string;
  name: string;
  description?: string;
  price: number;
  capacity?: number;
}

/** Lightweight food-menu option used by the booking customization UI (52.1). */
export interface FoodMenuOption {
  id: string;
  name: string;
  type?: string;
  menuType?: string;
  perPlatePrice: number;
  minimumOrder?: number;
}

/** Banquet hall pricing block (veg / non-veg per plate, hall rent, package). */
export interface BanquetHallOption {
  id: string;
  name?: string;
  hallType?: string;
  pricing?: Record<string, unknown>;
}

/** Lightweight decoration-package option used by the booking customization UI (52.1). */
export interface DecorationPackageOption {
  id: string;
  name: string;
  tier?: string;
  description?: string;
  price: number;
}

export interface Vendor {
  id: string;
  businessName: string;
  description?: string;
  city?: string;
  state?: string;
  rating?: number;
  totalBookings?: number;
  trustScore?: number;
  isFeatured?: boolean;
  reviewCount?: number;
  services?: Service[];
  branches?: VendorBranch[];
  reviews?: Review[];
  documents?: Array<{ type: string; isVerified: boolean }>;
  _count?: { bookings?: number };
}

export interface VendorBranch {
  id: string;
  name: string;
  address?: string;
  phone?: string;
}

export type BookingStatus =
  | "PENDING"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "DISPUTED";

export type PaymentStatus =
  | "PENDING"
  | "PARTIAL"
  | "PAID"
  | "REFUNDED"
  | "FAILED";

export type MilestoneStatus = "PENDING" | "PAID" | "OVERDUE" | "WAIVED";

export interface PaymentMilestone {
  id: string;
  bookingId?: string;
  step: number;
  name: string;
  description?: string;
  percentage: number;
  amount: number;
  dueDate: string;
  status: MilestoneStatus;
  paidAt?: string;
  lateFee?: number;
  earlyDiscount?: number;
}

export interface Booking {
  id: string;
  bookingNumber?: string;
  status: BookingStatus;
  bookingType?: string;
  eventType?: string;
  eventDate?: string;
  eventTime?: string;
  guestCount?: number;
  baseAmount?: number;
  discountAmount?: number;
  taxAmount?: number;
  platformFee?: number;
  totalAmount?: number;
  paidAmount?: number;
  paymentStatus?: PaymentStatus;
  specialRequests?: string;
  createdAt?: string;
  vendor?: Vendor;
  service?: Service;
  milestones?: PaymentMilestone[];
  customizations?: Record<string, unknown>;
}

export interface BookingHistoryEntry {
  id: string;
  action: string;
  note?: string;
  fromStatus?: string;
  toStatus?: string;
  createdAt: string;
}

export interface Review {
  id: string;
  rating: number;
  comment?: string;
  photos?: string[];
  helpfulCount?: number;
  categoryRatings?: Record<string, number>;
  response?: string;
  createdAt: string;
  user?: { name?: string };
}

export type QuoteRequestStatus =
  | "PENDING"
  | "QUOTED"
  | "NEGOTIATING"
  | "ACCEPTED"
  | "REJECTED"
  | "EXPIRED";

export interface QuoteItem {
  id?: string;
  name: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  total?: number;
}

export interface Quote {
  id: string;
  version: number;
  issuedBy: "VENDOR" | "USER";
  items: QuoteItem[];
  subtotal: number;
  discount: number;
  taxes: number;
  total: number;
  notes?: string;
  validUntil?: string;
  status: string;
  createdAt: string;
}

export interface QuoteRequest {
  id: string;
  status: QuoteRequestStatus;
  eventType?: string;
  eventDate?: string;
  guestCount?: number;
  budget?: number;
  requirements?: string;
  createdAt: string;
  expiresAt?: string;
  vendor?: Vendor;
  service?: Service;
  quotes?: Quote[];
}

export type SiteVisitStatus =
  | "REQUESTED"
  | "CONFIRMED"
  | "COMPLETED"
  | "NO_SHOW"
  | "CANCELLED";

export interface VisitSlot {
  date: string;
  timeRange: string;
}

export interface SiteVisit {
  id: string;
  status: SiteVisitStatus;
  preferredSlots?: { slots?: VisitSlot[]; purpose?: string; requirements?: string };
  confirmedSlot?: { slot?: VisitSlot; meetingAddress?: string; contactName?: string; contactPhone?: string };
  createdAt: string;
  vendor?: Vendor;
  service?: Service;
}

export interface NotificationItem {
  id: string;
  type?: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface EscrowWallet {
  id: string;
  balance: number;
  lockedBalance: number;
  availableBalance: number;
  currency: string;
}

export interface EscrowTransaction {
  id: string;
  walletId?: string;
  type: string;
  amount: number;
  status: string;
  fromParty?: string | null;
  toParty?: string | null;
  description?: string | null;
  bookingId?: string | null;
  booking?: { bookingNumber?: string; vendor?: { businessName?: string } } | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface PackageServiceLine {
  serviceId: string;
  serviceName?: string;
  amount: number;
  vendorId?: string;
}

export interface PackageQuote {
  name?: string;
  services: PackageServiceLine[];
  baseTotal: number;
  discountPercentage: number;
  discountAmount: number;
  finalTotal: number;
  savings: number;
  allAvailable?: boolean;
}
