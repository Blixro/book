import {
  vendorRegistrationSchema,
  vendorProfileUpdateSchema,
  vendorStaffCreateSchema,
  vendorStaffUpdateSchema,
} from "./vendor";

const validBase = {
  businessName: "Grand Events Co",
  businessType: "BANQUET_HALL",
  panNumber: "ABCDE1234F",
  businessAddress: {
    line1: "123 Main Road",
    city: "Mumbai",
    state: "Maharashtra",
    pincode: "400001",
  },
  serviceAreas: [{ type: "CITY", cities: ["Mumbai", "Pune"] }],
  bankDetails: {
    accountHolder: "Grand Events Co",
    accountNumber: "123456789012",
    ifsc: "HDFC0001234",
    bankName: "HDFC Bank",
  },
};

describe("vendorRegistrationSchema", () => {
  it("accepts a valid vendor registration with a single service type", () => {
    const result = vendorRegistrationSchema.safeParse(validBase);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.businessType).toBe("BANQUET_HALL");
      expect(result.data.panNumber).toBe("ABCDE1234F");
    }
  });

  it("accepts a valid GST number when provided", () => {
    const result = vendorRegistrationSchema.safeParse({
      ...validBase,
      gstNumber: "27ABCDE1234F1Z5",
    });
    expect(result.success).toBe(true);
  });

  it("rejects an invalid GST number format", () => {
    const result = vendorRegistrationSchema.safeParse({
      ...validBase,
      gstNumber: "INVALIDGST123",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid PAN number format", () => {
    const result = vendorRegistrationSchema.safeParse({
      ...validBase,
      panNumber: "12345ABCDE",
    });
    expect(result.success).toBe(false);
  });

  it("requires a PAN number", () => {
    const { panNumber, ...withoutPan } = validBase;
    const result = vendorRegistrationSchema.safeParse(withoutPan);
    expect(result.success).toBe(false);
  });

  it("rejects an unsupported business type", () => {
    const result = vendorRegistrationSchema.safeParse({
      ...validBase,
      businessType: "ROCKET_LAUNCH",
    });
    expect(result.success).toBe(false);
  });

  it("parses JSON string fields from multipart form submissions", () => {
    const result = vendorRegistrationSchema.safeParse({
      ...validBase,
      businessAddress: JSON.stringify(validBase.businessAddress),
      serviceAreas: JSON.stringify(validBase.serviceAreas),
      bankDetails: JSON.stringify(validBase.bankDetails),
      multiServiceEnabled: "false",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.businessAddress.city).toBe("Mumbai");
      expect(result.data.multiServiceEnabled).toBe(false);
    }
  });

  it("requires at least one service area", () => {
    const result = vendorRegistrationSchema.safeParse({
      ...validBase,
      serviceAreas: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid IFSC code in bank details", () => {
    const result = vendorRegistrationSchema.safeParse({
      ...validBase,
      bankDetails: { ...validBase.bankDetails, ifsc: "BADIFSC" },
    });
    expect(result.success).toBe(false);
  });
});

describe("vendorProfileUpdateSchema", () => {
  const validAddress = {
    line1: "456 Market Street",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560001",
  };

  const validServiceAreas = [
    { type: "CITY", cities: ["Bengaluru", "Mysuru"] },
    { type: "RADIUS", centerPoint: { lat: 12.97, lng: 77.59 }, radiusKm: 25 },
  ];

  const validBankDetails = {
    accountHolder: "Grand Events Co",
    accountNumber: "987654321098",
    ifsc: "ICIC0004567",
    bankName: "ICICI Bank",
  };

  it("accepts updating only the business address", () => {
    const result = vendorProfileUpdateSchema.safeParse({
      businessAddress: validAddress,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.businessAddress?.city).toBe("Bengaluru");
      expect(result.data.bankDetails).toBeUndefined();
      expect(result.data.serviceAreas).toBeUndefined();
    }
  });

  it("accepts updating only the service areas", () => {
    const result = vendorProfileUpdateSchema.safeParse({
      serviceAreas: validServiceAreas,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.serviceAreas).toHaveLength(2);
      expect(result.data.serviceAreas?.[0].type).toBe("CITY");
      expect(result.data.serviceAreas?.[1].radiusKm).toBe(25);
    }
  });

  it("accepts updating only the bank details for settlements", () => {
    const result = vendorProfileUpdateSchema.safeParse({
      bankDetails: validBankDetails,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.bankDetails?.ifsc).toBe("ICIC0004567");
      expect(result.data.bankDetails?.accountNumber).toBe("987654321098");
    }
  });

  it("accepts updating only the business name", () => {
    const result = vendorProfileUpdateSchema.safeParse({
      businessName: "Grand Events & Co",
    });
    expect(result.success).toBe(true);
  });

  it("accepts a combined partial update of multiple fields", () => {
    const result = vendorProfileUpdateSchema.safeParse({
      businessName: "Grand Events Co",
      businessAddress: validAddress,
      serviceAreas: validServiceAreas,
      bankDetails: validBankDetails,
    });
    expect(result.success).toBe(true);
  });

  it("rejects an empty update with no fields provided", () => {
    const result = vendorProfileUpdateSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("rejects an invalid IFSC code in bank details", () => {
    const result = vendorProfileUpdateSchema.safeParse({
      bankDetails: { ...validBankDetails, ifsc: "BADIFSC" },
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid account number in bank details", () => {
    const result = vendorProfileUpdateSchema.safeParse({
      bankDetails: { ...validBankDetails, accountNumber: "12" },
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid pincode in the business address", () => {
    const result = vendorProfileUpdateSchema.safeParse({
      businessAddress: { ...validAddress, pincode: "12" },
    });
    expect(result.success).toBe(false);
  });

  it("rejects an empty service areas array", () => {
    const result = vendorProfileUpdateSchema.safeParse({
      serviceAreas: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a business name that is too short", () => {
    const result = vendorProfileUpdateSchema.safeParse({
      businessName: "A",
    });
    expect(result.success).toBe(false);
  });

  it("parses JSON string fields from multipart form submissions", () => {
    const result = vendorProfileUpdateSchema.safeParse({
      businessAddress: JSON.stringify(validAddress),
      serviceAreas: JSON.stringify(validServiceAreas),
      bankDetails: JSON.stringify(validBankDetails),
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.businessAddress?.city).toBe("Bengaluru");
      expect(result.data.bankDetails?.bankName).toBe("ICICI Bank");
      expect(result.data.serviceAreas).toHaveLength(2);
    }
  });
});

/**
 * Unit tests for the vendor staff management validation schemas.
 *
 * Covers Requirement 2.10 (vendor staff management): creating staff with
 * branch assignment, certifications and portfolios, and partial updates
 * including unassigning a staff member from a branch.
 */
describe("vendorStaffCreateSchema", () => {
  const validStaff = {
    name: "Asha Verma",
    role: "Makeup Artist",
  };

  it("accepts a minimal valid staff member (name + role)", () => {
    const result = vendorStaffCreateSchema.safeParse(validStaff);
    expect(result.success).toBe(true);
  });

  it("accepts a full staff member with branch, certifications and portfolio", () => {
    const result = vendorStaffCreateSchema.safeParse({
      ...validStaff,
      branchId: "branch-123",
      phone: "9876543210",
      email: "asha@example.com",
      photo: "https://cdn.example.com/asha.jpg",
      experience: 6,
      certifications: ["Bridal Makeup Level 2", "Skincare Diploma"],
      portfolio: [
        {
          title: "Bridal Look",
          category: "Bridal",
          beforePhoto: "https://cdn.example.com/before.jpg",
          afterPhoto: "https://cdn.example.com/after.jpg",
          description: "Traditional bridal makeup",
        },
      ],
      status: "ACTIVE",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.branchId).toBe("branch-123");
      expect(result.data.certifications).toHaveLength(2);
      expect(result.data.portfolio?.[0].title).toBe("Bridal Look");
    }
  });

  it("coerces a numeric-string experience from form submissions", () => {
    const result = vendorStaffCreateSchema.safeParse({
      ...validStaff,
      experience: "4",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.experience).toBe(4);
    }
  });

  it("rejects a missing role", () => {
    const result = vendorStaffCreateSchema.safeParse({ name: "Asha Verma" });
    expect(result.success).toBe(false);
  });

  it("rejects an empty name", () => {
    const result = vendorStaffCreateSchema.safeParse({ ...validStaff, name: "" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid phone number", () => {
    const result = vendorStaffCreateSchema.safeParse({
      ...validStaff,
      phone: "12345",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    const result = vendorStaffCreateSchema.safeParse({
      ...validStaff,
      email: "not-an-email",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a negative experience", () => {
    const result = vendorStaffCreateSchema.safeParse({
      ...validStaff,
      experience: -2,
    });
    expect(result.success).toBe(false);
  });

  it("rejects a portfolio item missing the required title", () => {
    const result = vendorStaffCreateSchema.safeParse({
      ...validStaff,
      portfolio: [{ category: "Bridal" }],
    });
    expect(result.success).toBe(false);
  });
});

describe("vendorStaffUpdateSchema", () => {
  it("accepts a single-field update (role only)", () => {
    const result = vendorStaffUpdateSchema.safeParse({ role: "Senior Stylist" });
    expect(result.success).toBe(true);
  });

  it("accepts reassigning the staff member to a different branch", () => {
    const result = vendorStaffUpdateSchema.safeParse({ branchId: "branch-456" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.branchId).toBe("branch-456");
    }
  });

  it("accepts unassigning the staff member via branchId null", () => {
    const result = vendorStaffUpdateSchema.safeParse({ branchId: null });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.branchId).toBeNull();
    }
  });

  it("accepts updating certifications and portfolio", () => {
    const result = vendorStaffUpdateSchema.safeParse({
      certifications: ["Advanced Hairstyling"],
      portfolio: [{ title: "Party Look", category: "Party" }],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.certifications).toEqual(["Advanced Hairstyling"]);
      expect(result.data.portfolio).toHaveLength(1);
    }
  });

  it("rejects an empty update with no fields provided", () => {
    const result = vendorStaffUpdateSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("rejects an empty branchId string (must be null to unassign)", () => {
    const result = vendorStaffUpdateSchema.safeParse({ branchId: "" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid status value", () => {
    const result = vendorStaffUpdateSchema.safeParse({ status: "ARCHIVED" });
    expect(result.success).toBe(false);
  });
});
