import { z } from "zod";

// Indian business identifier formats
// GST: 2-digit state code + 10-char PAN + entity code + 'Z' + checksum
const GST_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
// PAN: 5 letters + 4 digits + 1 letter
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

// Supported vendor service types (mirrors Prisma VendorType enum)
export const VENDOR_TYPES = [
  "HOTEL",
  "BANQUET_HALL",
  "SALON",
  "TENT_HOUSE",
  "PHOTOGRAPHY",
  "CATERING",
  "DJ_MUSIC",
  "FARM_HOUSE",
  "MEHNDI",
  "PANDIT",
  "TRANSPORT",
  "BAR",
  "LIVE_STREAMING",
  "CAKE",
  "CHOREOGRAPHY",
] as const;

// Helper to accept JSON either as an object (application/json) or a string
// (multipart/form-data fields are transmitted as strings).
const jsonObject = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((value) => {
    if (typeof value === "string") {
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    }
    return value;
  }, schema);

const jsonBoolean = z.preprocess((value) => {
  if (typeof value === "string") {
    if (value === "true") return true;
    if (value === "false") return false;
  }
  return value;
}, z.boolean());

const addressSchema = z.object({
  line1: z.string().min(1, "Address line 1 is required"),
  line2: z.string().optional(),
  city: z.string().min(1, "City is required"),
  state: z.string().min(1, "State is required"),
  pincode: z
    .string()
    .regex(/^[0-9]{6}$/, "Pincode must be 6 digits"),
  country: z.string().optional().default("India"),
});

const bankDetailsSchema = z.object({
  accountHolder: z.string().min(1, "Account holder name is required"),
  accountNumber: z
    .string()
    .regex(/^[0-9]{9,18}$/, "Account number must be 9-18 digits"),
  ifsc: z
    .string()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Invalid IFSC code"),
  bankName: z.string().min(1, "Bank name is required"),
});

const serviceAreaSchema = z.object({
  type: z.enum(["CITY", "RADIUS"]),
  cities: z.array(z.string()).optional(),
  centerPoint: z
    .object({ lat: z.number(), lng: z.number() })
    .optional(),
  radiusKm: z.number().positive().optional(),
});

/**
 * Vendor registration schema.
 * A single service type is selected during registration (single-service
 * selection); multi-service capability is enabled later via approval.
 */
export const vendorRegistrationSchema = z.object({
  businessName: z
    .string()
    .min(2, "Business name must be at least 2 characters"),
  businessType: z.enum(VENDOR_TYPES, {
    errorMap: () => ({ message: "Invalid business/service type" }),
  }),
  gstNumber: z
    .string()
    .regex(GST_REGEX, "Invalid GST number format")
    .optional(),
  panNumber: z.string().regex(PAN_REGEX, "Invalid PAN number format"),
  registrationNumber: z
    .string()
    .min(1, "Registration number cannot be empty")
    .optional(),
  businessAddress: jsonObject(addressSchema),
  serviceAreas: jsonObject(z.array(serviceAreaSchema).min(1, "At least one service area is required")),
  bankDetails: jsonObject(bankDetailsSchema),
  multiServiceEnabled: jsonBoolean.optional(),
});

export type VendorRegistrationInput = z.infer<typeof vendorRegistrationSchema>;

/**
 * Vendor profile self-update schema.
 *
 * Used by the authenticated vendor to manage their own profile via
 * PUT /vendors/profile. All fields are optional so the vendor can perform
 * partial updates (e.g. update only their bank details for settlements, or
 * only their service areas). The same address / bank / service-area
 * sub-schemas used during registration are reused here for consistency.
 *
 * Document files (GST certificate, PAN card, business license) are handled
 * separately via multipart upload in the route handler and are not part of
 * this body schema.
 */
export const vendorProfileUpdateSchema = z
  .object({
    businessName: z
      .string()
      .min(2, "Business name must be at least 2 characters"),
    businessAddress: jsonObject(addressSchema),
    serviceAreas: jsonObject(
      z.array(serviceAreaSchema).min(1, "At least one service area is required")
    ),
    bankDetails: jsonObject(bankDetailsSchema),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided to update the profile",
  });

export type VendorProfileUpdateInput = z.infer<typeof vendorProfileUpdateSchema>;

/**
 * Multi-service upgrade schema.
 *
 * Used by an approved vendor to add an additional service type to their
 * account via POST /vendors/services/add-type. A vendor selects a single
 * service type at registration; adding more requires this explicit request.
 * The requested `businessType` must be a valid VendorType.
 */
export const vendorAddServiceTypeSchema = z.object({
  businessType: z.enum(VENDOR_TYPES, {
    errorMap: () => ({ message: "Invalid business/service type" }),
  }),
});

export type VendorAddServiceTypeInput = z.infer<
  typeof vendorAddServiceTypeSchema
>;

/**
 * Staff portfolio item schema.
 *
 * Each portfolio item showcases a piece of a staff member's work (e.g. a
 * bridal makeup look or a decoration setup) with optional before/after photos.
 * Mirrors the `PortfolioItem` shape from the design document.
 */
const portfolioItemSchema = z.object({
  title: z.string().min(1, "Portfolio item title is required"),
  category: z.string().min(1, "Portfolio item category is required"),
  beforePhoto: z.string().min(1).optional(),
  afterPhoto: z.string().min(1).optional(),
  description: z.string().optional(),
});

export type PortfolioItemInput = z.infer<typeof portfolioItemSchema>;

/**
 * Multi-service capability request schema.
 *
 * Used by an approved vendor to request multi-service capability via
 * POST /vendors/services/request-multi-service. The vendor may optionally
 * provide a short note describing which additional services they intend to
 * offer and why; an admin reviews the request before enabling the capability.
 */
export const vendorMultiServiceRequestSchema = z.object({
  note: z
    .string()
    .trim()
    .min(1, "Note cannot be empty")
    .max(1000, "Note must be at most 1000 characters")
    .optional(),
});

export type VendorMultiServiceRequestInput = z.infer<
  typeof vendorMultiServiceRequestSchema
>;

/**
 * Vendor branch creation schema.
 *
 * Used by an authenticated vendor to create a branch via
 * POST /vendors/branches. A vendor may own multiple branches. The `address`
 * reuses the shared address sub-schema for consistency with registration.
 * `status` is optional and defaults to ACTIVE.
 */
export const vendorBranchCreateSchema = z.object({
  name: z.string().min(1, "Branch name is required"),
  address: jsonObject(addressSchema),
  manager: z.string().min(1).optional(),
  phone: z
    .string()
    .regex(/^[0-9]{10}$/, "Phone must be 10 digits")
    .optional(),
  email: z.string().email("Invalid email address").optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});

export type VendorBranchCreateInput = z.infer<typeof vendorBranchCreateSchema>;

/**
 * Vendor branch update schema.
 *
 * Used by an authenticated vendor to update one of their own branches via
 * PUT /vendors/branches/:id. All fields are optional so partial updates are
 * supported. At least one field must be supplied.
 */
export const vendorBranchUpdateSchema = z
  .object({
    name: z.string().min(1, "Branch name is required"),
    address: jsonObject(addressSchema),
    manager: z.string().min(1),
    phone: z.string().regex(/^[0-9]{10}$/, "Phone must be 10 digits"),
    email: z.string().email("Invalid email address"),
    status: z.enum(["ACTIVE", "INACTIVE"]),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided to update the branch",
  });

export type VendorBranchUpdateInput = z.infer<typeof vendorBranchUpdateSchema>;

/**
 * Vendor staff creation schema.
 *
 * Used by an authenticated vendor to add a staff member via
 * POST /vendors/staff. Staff may optionally be assigned to one of the
 * vendor's branches (`branchId`); when supplied, the route handler validates
 * the branch belongs to the same vendor. `certifications` and `experience`
 * capture the staff member's portfolio/qualifications. `status` is optional
 * and defaults to ACTIVE.
 */
export const vendorStaffCreateSchema = z.object({
  name: z.string().min(1, "Staff name is required"),
  role: z.string().min(1, "Staff role is required"),
  branchId: z.string().min(1).optional(),
  phone: z
    .string()
    .regex(/^[0-9]{10}$/, "Phone must be 10 digits")
    .optional(),
  email: z.string().email("Invalid email address").optional(),
  photo: z.string().min(1).optional(),
  experience: z.coerce
    .number()
    .int("Experience must be a whole number of years")
    .min(0, "Experience cannot be negative")
    .optional(),
  certifications: z.array(z.string().min(1)).optional(),
  portfolio: z.array(portfolioItemSchema).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});

export type VendorStaffCreateInput = z.infer<typeof vendorStaffCreateSchema>;

/**
 * Vendor staff update schema.
 *
 * Used by an authenticated vendor to update one of their own staff members via
 * PUT /vendors/staff/:id. All fields are optional so partial updates are
 * supported. At least one field must be supplied. `branchId` may be set to
 * null to unassign the staff member from a branch.
 */
export const vendorStaffUpdateSchema = z
  .object({
    name: z.string().min(1, "Staff name is required"),
    role: z.string().min(1, "Staff role is required"),
    branchId: z.string().min(1).nullable(),
    phone: z.string().regex(/^[0-9]{10}$/, "Phone must be 10 digits"),
    email: z.string().email("Invalid email address"),
    photo: z.string().min(1),
    experience: z.coerce
      .number()
      .int("Experience must be a whole number of years")
      .min(0, "Experience cannot be negative"),
    certifications: z.array(z.string().min(1)),
    portfolio: z.array(portfolioItemSchema),
    status: z.enum(["ACTIVE", "INACTIVE"]),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided to update the staff member",
  });

export type VendorStaffUpdateInput = z.infer<typeof vendorStaffUpdateSchema>;
