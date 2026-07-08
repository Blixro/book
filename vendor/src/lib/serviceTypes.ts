import type { VendorType } from "../types";

// ---------------------------------------------------------------------------
// Service-type metadata used by the service-listing + creation wizard (56.1).
// Each of the 7 supported service types carries an icon, a human label, the
// advanced configuration resource it exposes (room types / halls / menus /
// packages), and a curated amenity list for the amenity selector.
// ---------------------------------------------------------------------------

export type AdvancedConfigKey =
  | "ROOM_TYPES"
  | "BANQUET_HALLS"
  | "FOOD_MENUS"
  | "DECORATION_PACKAGES"
  | "NONE";

export interface ServiceTypeMeta {
  type: VendorType;
  label: string;
  icon: string;
  blurb: string;
  /** Advanced sub-resources surfaced on the service detail/config screen. */
  advancedConfigs: AdvancedConfigKey[];
  /** Suggested amenities for the amenity selector. */
  amenities: string[];
}

export const SERVICE_TYPES: Record<VendorType, ServiceTypeMeta> = {
  HOTEL: {
    type: "HOTEL",
    label: "Hotel / Resort",
    icon: "🏨",
    blurb: "Rooms, suites and stays with per-room configuration.",
    advancedConfigs: ["ROOM_TYPES"],
    amenities: [
      "Free WiFi",
      "Air Conditioning",
      "Swimming Pool",
      "Restaurant",
      "Room Service",
      "Parking",
      "Power Backup",
      "Elevator",
      "Laundry",
      "Spa",
      "Gym",
      "Bar",
      "24x7 Front Desk",
      "Airport Shuttle",
    ],
  },
  BANQUET_HALL: {
    type: "BANQUET_HALL",
    label: "Banquet Hall",
    icon: "🎪",
    blurb: "Halls, lawns and venues with menus and decoration packages.",
    advancedConfigs: ["BANQUET_HALLS", "FOOD_MENUS", "DECORATION_PACKAGES"],
    amenities: [
      "Air Conditioning",
      "Valet Parking",
      "In-house Catering",
      "Decoration",
      "Stage",
      "Green Room",
      "Bridal Room",
      "DJ Allowed",
      "Power Backup",
      "Sound System",
      "Projector",
      "Dance Floor",
    ],
  },
  SALON: {
    type: "SALON",
    label: "Salon",
    icon: "💇",
    blurb: "Bridal, party and grooming services with artist portfolios.",
    advancedConfigs: ["NONE"],
    amenities: [
      "Air Conditioning",
      "Home Service",
      "Bridal Packages",
      "Certified Artists",
      "Premium Products",
      "Parking",
      "WiFi",
      "Card Payment",
    ],
  },
  TENT_HOUSE: {
    type: "TENT_HOUSE",
    label: "Tent House",
    icon: "⛺",
    blurb: "Tents, furniture, lighting and event equipment rental.",
    advancedConfigs: ["NONE"],
    amenities: [
      "Tents",
      "Chairs & Tables",
      "Lighting",
      "Cutlery",
      "Fans",
      "Air Coolers",
      "Carpets",
      "Stage Setup",
      "Generator",
      "Transport",
    ],
  },
  PHOTOGRAPHY: {
    type: "PHOTOGRAPHY",
    label: "Photography",
    icon: "📷",
    blurb: "Wedding, candid and pre-wedding shoots with sample galleries.",
    advancedConfigs: ["NONE"],
    amenities: [
      "Candid Photography",
      "Pre-wedding Shoot",
      "Drone Coverage",
      "Cinematic Video",
      "Same-day Edit",
      "Photo Album",
      "Online Gallery",
      "Multiple Photographers",
    ],
  },
  CATERING: {
    type: "CATERING",
    label: "Catering",
    icon: "🍽️",
    blurb: "Per-plate menus, live counters and beverage packages.",
    advancedConfigs: ["FOOD_MENUS"],
    amenities: [
      "Veg Menu",
      "Non-veg Menu",
      "Jain Food",
      "Live Counters",
      "Beverages",
      "Serving Staff",
      "Crockery",
      "Buffet Setup",
      "Custom Menu",
    ],
  },
  DJ_MUSIC: {
    type: "DJ_MUSIC",
    label: "DJ / Music",
    icon: "🎧",
    blurb: "DJ setups, sound and lighting with package/hourly pricing.",
    advancedConfigs: ["NONE"],
    amenities: [
      "Sound System",
      "DJ Console",
      "LED Lighting",
      "Smoke Machine",
      "Live Band",
      "Stage Setup",
      "Wireless Mics",
      "Generator",
    ],
  },
};

export const SERVICE_TYPE_LIST: ServiceTypeMeta[] = Object.values(SERVICE_TYPES);

// ---------------------------------------------------------------------------
// Per-service-type KYC document requirements (55.2).
// Some businesses must be GST-registered (banquet halls, catering), while
// others (salon, photography/arts, small rooms, DJ) can onboard with PAN only.
// `licenseSlot` reuses the backend's `businessLicense` multipart field but
// relabels it to the licence that matters for that trade.
// ---------------------------------------------------------------------------
export interface DocRequirement {
  /** GST registration + certificate is mandatory for this business type. */
  gstRequired: boolean;
  /** The trade/operating licence (businessLicense slot) is mandatory. */
  licenseRequired: boolean;
  /** Human label for the businessLicense document slot. */
  licenseLabel: string;
  /** Short explanation shown to the vendor on the documents step. */
  note: string;
}

export const DOCUMENT_REQUIREMENTS: Record<VendorType, DocRequirement> = {
  HOTEL: {
    gstRequired: false,
    licenseRequired: false,
    licenseLabel: "Hotel / Trade Licence",
    note: "PAN is mandatory. GST is needed only if your hotel is GST-registered (turnover above the threshold). A hotel/trade licence is recommended.",
  },
  BANQUET_HALL: {
    gstRequired: true,
    licenseRequired: true,
    licenseLabel: "Trade / Fire-Safety Licence",
    note: "Banquet halls must provide a GST certificate and a trade/fire-safety licence, along with PAN.",
  },
  CATERING: {
    gstRequired: true,
    licenseRequired: true,
    licenseLabel: "FSSAI Food Licence",
    note: "Catering businesses must provide a GST certificate and an FSSAI food licence, along with PAN.",
  },
  TENT_HOUSE: {
    gstRequired: false,
    licenseRequired: false,
    licenseLabel: "Trade Licence",
    note: "PAN is mandatory. GST is optional for tent houses; add it only if registered.",
  },
  SALON: {
    gstRequired: false,
    licenseRequired: false,
    licenseLabel: "Shop & Establishment Licence",
    note: "Salons usually don't need GST. PAN is enough; a Shop & Establishment licence is optional.",
  },
  PHOTOGRAPHY: {
    gstRequired: false,
    licenseRequired: false,
    licenseLabel: "Business Licence",
    note: "Photography / arts businesses usually don't need GST. PAN is enough.",
  },
  DJ_MUSIC: {
    gstRequired: false,
    licenseRequired: false,
    licenseLabel: "Business Licence",
    note: "GST is optional for DJ / music vendors. PAN is enough.",
  },
};

/** Convenience accessor with a safe default. */
export const docRequirementFor = (type: VendorType | ""): DocRequirement =>
  (type && DOCUMENT_REQUIREMENTS[type]) || {
    gstRequired: false,
    licenseRequired: false,
    licenseLabel: "Business Licence",
    note: "PAN is mandatory. Add GST only if your business is GST-registered.",
  };


export const ADVANCED_CONFIG_LABELS: Record<AdvancedConfigKey, string> = {
  ROOM_TYPES: "Room Types",
  BANQUET_HALLS: "Banquet Halls",
  FOOD_MENUS: "Food Menus",
  DECORATION_PACKAGES: "Decoration Packages",
  NONE: "",
};

export const BOOKING_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
  "DISPUTED",
] as const;

export const QUOTE_REQUEST_STATUSES = [
  "PENDING",
  "QUOTED",
  "NEGOTIATING",
  "ACCEPTED",
  "REJECTED",
  "EXPIRED",
] as const;

export const SERVICE_STATUSES = ["DRAFT", "ACTIVE", "INACTIVE"] as const;
