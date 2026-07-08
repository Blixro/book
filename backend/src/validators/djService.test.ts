import {
  djEquipmentSchema,
  djPackageSchema,
  djConfigSchema,
  updateDjPackageSchema,
} from "./djService";

/**
 * Unit tests for the DJ & music service validation schemas.
 *
 * Covers Requirement 3.25 (DJ / music service management): equipment lists
 * (speakers, lights, stage setup), music genre specializations, package-based
 * pricing and optional hourly pricing. The config-level superRefine enforces
 * that at least one pricing model (a package or an hourly rate) is present so
 * the listing is bookable. The schemas are pure (no DB / network).
 */

describe("djEquipmentSchema", () => {
  it.each(["SPEAKERS", "LIGHTS", "STAGE_SETUP", "MIXER", "MICROPHONE", "LED_WALL"])(
    "accepts the %s equipment category",
    (category) => {
      const result = djEquipmentSchema.safeParse({
        name: `${category} unit`,
        category,
        quantity: 4,
      });
      expect(result.success).toBe(true);
    }
  );

  it("defaults category to OTHER and quantity to 1", () => {
    const result = djEquipmentSchema.safeParse({ name: "Cables" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.category).toBe("OTHER");
      expect(result.data.quantity).toBe(1);
    }
  });

  it("rejects an empty equipment name", () => {
    const result = djEquipmentSchema.safeParse({ name: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a fractional quantity", () => {
    const result = djEquipmentSchema.safeParse({
      name: "Speakers",
      category: "SPEAKERS",
      quantity: 2.5,
    });
    expect(result.success).toBe(false);
  });

  it("rejects a quantity below 1", () => {
    const result = djEquipmentSchema.safeParse({
      name: "Subwoofer",
      category: "SUBWOOFER",
      quantity: 0,
    });
    expect(result.success).toBe(false);
  });
});

describe("djPackageSchema", () => {
  const valid = {
    name: "Sangeet Night",
    durationHours: 5,
    price: 35000,
  };

  it("accepts a valid DJ package", () => {
    const result = djPackageSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("defaults inclusions and genres to empty arrays", () => {
    const result = djPackageSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.inclusions).toEqual([]);
      expect(result.data.genres).toEqual([]);
    }
  });

  it("accepts inclusions and genres when provided", () => {
    const result = djPackageSchema.safeParse({
      ...valid,
      inclusions: ["2 speakers", "LED wall", "DJ for 5 hours"],
      genres: ["Bollywood", "Punjabi", "EDM"],
    });
    expect(result.success).toBe(true);
  });

  it("rejects a package name shorter than 2 characters", () => {
    const result = djPackageSchema.safeParse({ ...valid, name: "A" });
    expect(result.success).toBe(false);
  });

  it("rejects a non-positive duration", () => {
    const result = djPackageSchema.safeParse({ ...valid, durationHours: 0 });
    expect(result.success).toBe(false);
  });

  it("rejects a negative price", () => {
    const result = djPackageSchema.safeParse({ ...valid, price: -1 });
    expect(result.success).toBe(false);
  });
});

describe("djConfigSchema (full replace)", () => {
  it("accepts a config with package-based pricing only", () => {
    const result = djConfigSchema.safeParse({
      equipment: [{ name: "JBL Speakers", category: "SPEAKERS", quantity: 2 }],
      genres: ["Bollywood", "EDM"],
      packages: [{ name: "Wedding DJ", durationHours: 6, price: 40000 }],
    });
    expect(result.success).toBe(true);
  });

  it("accepts a config with hourly pricing only", () => {
    const result = djConfigSchema.safeParse({
      genres: ["House"],
      hourlyRate: 5000,
      minimumHours: 3,
    });
    expect(result.success).toBe(true);
  });

  it("accepts a config with both pricing models", () => {
    const result = djConfigSchema.safeParse({
      packages: [{ name: "Reception", durationHours: 4, price: 25000 }],
      hourlyRate: 6000,
    });
    expect(result.success).toBe(true);
  });

  it("applies array defaults for a minimal hourly config", () => {
    const result = djConfigSchema.safeParse({ hourlyRate: 4000 });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.equipment).toEqual([]);
      expect(result.data.genres).toEqual([]);
      expect(result.data.packages).toEqual([]);
    }
  });

  it("rejects a config with no pricing model (superRefine)", () => {
    const result = djConfigSchema.safeParse({
      equipment: [{ name: "Lights", category: "LIGHTS", quantity: 4 }],
      genres: ["Techno"],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toMatch(
        /at least one pricing model/i
      );
    }
  });

  it("rejects an empty config (no packages and no hourly rate)", () => {
    const result = djConfigSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  it("treats a null hourlyRate with empty packages as no pricing model", () => {
    const result = djConfigSchema.safeParse({ hourlyRate: null, packages: [] });
    expect(result.success).toBe(false);
  });

  it("rejects a negative hourly rate", () => {
    const result = djConfigSchema.safeParse({ hourlyRate: -100 });
    expect(result.success).toBe(false);
  });

  it("rejects a minimumHours below 1", () => {
    const result = djConfigSchema.safeParse({
      hourlyRate: 5000,
      minimumHours: 0,
    });
    expect(result.success).toBe(false);
  });
});

describe("updateDjPackageSchema", () => {
  it("allows a partial update of just the price", () => {
    const result = updateDjPackageSchema.safeParse({ price: 45000 });
    expect(result.success).toBe(true);
  });

  it("still validates fields that are provided", () => {
    const result = updateDjPackageSchema.safeParse({ price: -1 });
    expect(result.success).toBe(false);
  });
});
