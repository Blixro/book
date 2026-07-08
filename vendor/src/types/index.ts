// Shared domain types for the Vendor Panel.
// These are intentionally permissive (optional fields) because the backend
// returns rich JSON blobs whose exact shape varies by service type.

export type VendorType =
  | "HOTEL"
  | "BANQUET_HALL"
  | "SALON"
  | "TENT_HOUSE"
  | "PHOTOGRAPHY"
  | "CATERING"
  | "DJ_MUSIC";

export type VendorStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";

export type ServiceStatus = "DRAFT" | "ACTIVE" | "INACTIVE";

export type BookingStatus =
  | "PENDING"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "DISPUTED";

export type QuoteRequestStatus =
  | "PENDING"
  | "QUOTED"
  | "NEGOTIATING"
  | "ACCEPTED"
  | "REJECTED"
  | "EXPIRED";

export type SettlementStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";

export interface AuthUser {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  role: string;
  vendorId?: string;
}

export interface Address {
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  pincode?: string;
  country?: string;
}

export interface BankDetails {
  accountNumber: string;
  ifsc: string;
  accountHolder: string;
  bankName?: string;
}

export interface VendorDocument {
  type: string;
  url?: string;
  fileName?: string;
  mimeType?: string;
  uploadedAt?: string;
}

export interface VendorBranch {
  id: string;
  vendorId: string;
  name: string;
  address?: Address;
  manager?: string;
  phone?: string;
  email?: string;
  status?: "ACTIVE" | "INACTIVE";
  createdAt?: string;
}

export interface VendorStaff {
  id: string;
  vendorId: string;
  branchId?: string | null;
  branch?: { id: string; name: string } | null;
  name: string;
  role: string;
  phone?: string;
  email?: string;
  photo?: string;
  experience?: number;
  certifications?: string[];
  status?: "ACTIVE" | "INACTIVE";
}

export interface VendorProfile {
  id: string;
  businessName: string;
  businessTypes: VendorType[];
  gstNumber?: string;
  panNumber?: string;
  registrationNumber?: string;
  businessAddress?: Address;
  serviceAreas?: unknown;
  bankDetails?: BankDetails;
  documents?: VendorDocument[];
  status: VendorStatus;
  approvalDate?: string;
  rejectionReason?: string;
  rating?: number;
  totalBookings?: number;
  multiServiceEnabled?: boolean;
  multiServiceRequested?: boolean;
  branches?: VendorBranch[];
  staff?: VendorStaff[];
  user?: { name: string; email?: string; phone?: string; profilePicture?: string };
  _count?: { services?: number; bookings?: number; reviews?: number };
}

export interface ServiceSummary {
  id: string;
  vendorId: string;
  serviceType: VendorType;
  name: string;
  description?: string;
  status: ServiceStatus;
  featured?: boolean;
  rating?: number;
  reviewCount?: number;
  categoryId: string;
  subCategoryId?: string | null;
  branchId?: string | null;
  category?: { id: string; name: string; slug?: string };
  media?: ServiceMedia;
  amenities?: Amenity[];
  pricing?: Record<string, unknown>;
  availability?: Record<string, unknown>;
  policies?: Record<string, unknown>;
  _count?: { roomTypes?: number; banquetHalls?: number; reviews?: number; bookings?: number };
  createdAt?: string;
}

export interface Photo {
  id: string;
  url: string;
  thumbnail?: string;
  category?: string;
  order?: number;
  caption?: string;
}

export interface ServiceMedia {
  photos?: Photo[];
  videos?: { id: string; url: string; caption?: string }[];
  virtualTours?: { id: string; url: string; type?: string }[];
}

export interface Amenity {
  id?: string;
  name: string;
  category?: string;
  custom?: boolean;
}

export interface Booking {
  id: string;
  bookingNumber?: string;
  status: BookingStatus;
  /** Backend field name. `type` is kept as a convenience alias. */
  bookingType?: string;
  type?: string;
  serviceType?: string;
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
  paymentStatus?: string;
  specialRequests?: string;
  user?: { id?: string; name?: string; phone?: string; email?: string };
  vendor?: { id?: string; businessName?: string };
  service?: { id?: string; name?: string; serviceType?: string };
  /** Backend returns milestones under `paymentMilestones`. */
  paymentMilestones?: PaymentMilestone[];
  milestones?: PaymentMilestone[];
  bookingServices?: {
    id: string;
    serviceName?: string;
    amount?: number;
    customizations?: Record<string, unknown>;
  }[];
  createdAt?: string;
}

export interface PaymentMilestone {
  id: string;
  step: number;
  name: string;
  description?: string;
  percentage: number;
  amount: number;
  dueDate: string;
  status: "PENDING" | "PAID" | "OVERDUE" | "WAIVED";
  paidAt?: string;
}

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
  requestId: string;
  version: number;
  issuedBy: "VENDOR" | "USER";
  items: QuoteItem[];
  subtotal: number;
  discount: number;
  taxes: number;
  total: number;
  notes?: string;
  validUntil?: string;
  status: "ACTIVE" | "COUNTERED" | "ACCEPTED" | "REJECTED" | "EXPIRED";
  createdAt?: string;
}

export interface QuoteRequest {
  id: string;
  status: QuoteRequestStatus;
  eventType?: string;
  eventDate?: string;
  guestCount?: number;
  budget?: number;
  requirements?: string;
  expiresAt?: string;
  createdAt?: string;
  user?: { id?: string; name?: string; phone?: string; email?: string };
  service?: { id?: string; name?: string; serviceType?: string };
  quotes?: Quote[];
}

export interface EscrowWallet {
  id?: string;
  balance: number;
  lockedBalance: number;
  availableBalance: number;
  currency?: string;
}

export interface EscrowTransaction {
  id: string;
  type: string;
  amount: number;
  status: string;
  description?: string;
  fromParty?: string;
  toParty?: string;
  bookingId?: string;
  createdAt?: string;
  completedAt?: string;
}

export interface Settlement {
  id: string;
  amount: number;
  commissionAmount: number;
  tdsAmount: number;
  gstAmount: number;
  netAmount: number;
  status: SettlementStatus;
  bankDetails?: Partial<BankDetails>;
  transferReference?: string;
  transferredAt?: string;
  createdAt?: string;
}

export interface SettlementPreview {
  revenue: number;
  commissionAmount: number;
  gstAmount: number;
  tdsAmount: number;
  netAmount: number;
  releaseCount: number;
  availableBalance: number;
  canRequest: boolean;
  rates?: { tdsRatePercent: number; gstRatePercent: number };
}

export interface AvailabilityBlock {
  id: string;
  serviceId?: string;
  startDate: string;
  endDate: string;
  reason?: string;
  type?: string;
}

export interface NotificationPreferences {
  email?: boolean;
  sms?: boolean;
  push?: boolean;
  inApp?: boolean;
  bookingUpdates?: boolean;
  quoteUpdates?: boolean;
  paymentUpdates?: boolean;
  marketing?: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export const SERVICE_TYPE_LABELS: Record<VendorType, string> = {
  HOTEL: "Hotel / Resort",
  BANQUET_HALL: "Banquet Hall",
  SALON: "Salon",
  TENT_HOUSE: "Tent House",
  PHOTOGRAPHY: "Photography",
  CATERING: "Catering",
  DJ_MUSIC: "DJ / Music",
};
