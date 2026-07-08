import {
  updateProfileSchema,
  changePasswordSchema,
  updatePreferencesSchema,
  createAddressSchema,
  updateAddressSchema,
} from "./users.validators";

/**
 * Unit tests for the user profile (CRUD) validation schemas.
 *
 * These cover Requirements 1.4 (profile management / update) and 1.5
 * (password change & account controls). The schemas are pure (no DB / network)
 * so they can be exercised in isolation.
 */

describe("updateProfileSchema", () => {
  it("accepts a valid partial profile update (name only)", () => {
    const result = updateProfileSchema.safeParse({ name: "Jane Doe" });
    expect(result.success).toBe(true);
  });

  it("accepts a full valid profile update", () => {
    const result = updateProfileSchema.safeParse({
      name: "Jane Doe",
      email: "jane@example.com",
      phone: "+91 98765 43210",
    });
    expect(result.success).toBe(true);
  });

  it("trims whitespace around the name", () => {
    const result = updateProfileSchema.safeParse({ name: "  Jane  " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe("Jane");
    }
  });

  it("rejects an empty object (at least one field required)", () => {
    const result = updateProfileSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("rejects a name shorter than 2 characters", () => {
    const result = updateProfileSchema.safeParse({ name: "A" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid email", () => {
    const result = updateProfileSchema.safeParse({ email: "not-an-email" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid phone number", () => {
    const result = updateProfileSchema.safeParse({ phone: "abc!!!" });
    expect(result.success).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("accepts a valid password change", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "oldPassword1",
      newPassword: "brandNewPassword2",
    });
    expect(result.success).toBe(true);
  });

  it("rejects a new password shorter than 8 characters", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "oldPassword1",
      newPassword: "short",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a missing current password", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "",
      newPassword: "brandNewPassword2",
    });
    expect(result.success).toBe(false);
  });

  it("rejects when the new password matches the current password", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "samePassword1",
      newPassword: "samePassword1",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a new password longer than 128 characters", () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: "oldPassword1",
      newPassword: "a".repeat(129),
    });
    expect(result.success).toBe(false);
  });
});

describe("updatePreferencesSchema", () => {
  it("accepts a single-field language update", () => {
    const result = updatePreferencesSchema.safeParse({ language: "en" });
    expect(result.success).toBe(true);
  });

  it("uppercases the currency code", () => {
    const result = updatePreferencesSchema.safeParse({ currency: "inr" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.currency).toBe("INR");
    }
  });

  it("accepts partial notification channel toggles", () => {
    const result = updatePreferencesSchema.safeParse({
      notifications: { channels: { EMAIL: false } },
    });
    expect(result.success).toBe(true);
  });

  it("accepts per-type notification overrides", () => {
    const result = updatePreferencesSchema.safeParse({
      notifications: { types: { BOOKING_CONFIRMED: { SMS: false } } },
    });
    expect(result.success).toBe(true);
  });

  it("rejects an empty object (at least one field required)", () => {
    const result = updatePreferencesSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("rejects an invalid currency code", () => {
    const result = updatePreferencesSchema.safeParse({ currency: "RUPEE" });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown notification channel (strict)", () => {
    const result = updatePreferencesSchema.safeParse({
      notifications: { channels: { TELEGRAM: true } },
    });
    expect(result.success).toBe(false);
  });
});

describe("createAddressSchema", () => {
  const valid = {
    line1: "12 MG Road",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560001",
  };

  it("accepts a minimal valid address", () => {
    const result = createAddressSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("accepts a full address with coordinates", () => {
    const result = createAddressSchema.safeParse({
      ...valid,
      label: "Home",
      line2: "Near Park",
      country: "India",
      landmark: "Opp. Mall",
      latitude: 12.97,
      longitude: 77.59,
      isDefault: true,
    });
    expect(result.success).toBe(true);
  });

  it("rejects a missing required field (city)", () => {
    const withoutCity = { line1: valid.line1, state: valid.state, pincode: valid.pincode };
    const result = createAddressSchema.safeParse(withoutCity);
    expect(result.success).toBe(false);
  });

  it("rejects an invalid pincode", () => {
    const result = createAddressSchema.safeParse({ ...valid, pincode: "12" });
    expect(result.success).toBe(false);
  });

  it("rejects an out-of-range latitude", () => {
    const result = createAddressSchema.safeParse({ ...valid, latitude: 100 });
    expect(result.success).toBe(false);
  });

  it("rejects unknown fields (strict)", () => {
    const result = createAddressSchema.safeParse({ ...valid, foo: "bar" });
    expect(result.success).toBe(false);
  });
});

describe("updateAddressSchema", () => {
  it("accepts a single-field update", () => {
    const result = updateAddressSchema.safeParse({ city: "Mumbai" });
    expect(result.success).toBe(true);
  });

  it("accepts toggling the default flag", () => {
    const result = updateAddressSchema.safeParse({ isDefault: true });
    expect(result.success).toBe(true);
  });

  it("rejects an empty object (at least one field required)", () => {
    const result = updateAddressSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("rejects an invalid pincode when provided", () => {
    const result = updateAddressSchema.safeParse({ pincode: "abc" });
    expect(result.success).toBe(false);
  });
});
