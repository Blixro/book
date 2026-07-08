import {
  tentTypeSchema,
  tentInventoryItemSchema,
  tentCustomPackageSchema,
  tentHouseConfigSchema,
  updateTentTypeSchema,
} from "./tentHouseService";

/**
 * Unit tests for the tent house service validation schemas.
 *
 * Covers Requirement 3.26 (tent house service management): storing tent types
 * and capacities, equipment inventory (chairs, tables, cutlery, AC, fans), and
 * custom package creation. The schemas are pure (no DB / network) so they can
 * be exercised in isolation.
 */

describe("tentTypeSchema", () => {
  const valid = {
    name: "Royal Shamiana",
    type: "SHAMIANA",
    capacity: { minimum: 50, maximum: 200 },
    price: 15000,
  };

  it("accepts a valid tent type with a capacity range", () => {
    const result = tentTypeSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("defaults photos to an empty array", () => {
    const result = tentTypeSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.photos).toEqual([]);
    }
  });

  it("rejects a maximum capacity below the minimum", () => {
    const result = tentTypeSchema.safeParse({
      ...valid,
      capacity: { minimum: 200, maximum: 50 },
    });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown tent type classification", () => {
    const result = tentTypeSchema.safeParse({ ...valid, type: "IGLOO" });
    expect(result.success).toBe(false);
  });

  it("rejects a negative price", () => {
    const result = tentTypeSchema.safeParse({ ...valid, price: -1 });
    expect(result.success).toBe(false);
  });
});

describe("tentInventoryItemSchema", () => {
  it.each(["CHAIRS", "TABLES", "CUTLERY", "AC", "FANS"])(
    "accepts the %s equipment category",
    (category) => {
      const result = tentInventoryItemSchema.safeParse({
        name: `${category} unit`,
        category,
        totalQuantity: 100,
        unitPrice: 25,
      });
      expect(result.success).toBe(true);
    }
  );

  it("defaults category to OTHER when omitted", () => {
    const result = tentInventoryItemSchema.safeParse({
      name: "Misc item",
      totalQuantity: 10,
      unitPrice: 5,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.category).toBe("OTHER");
    }
  });

  it("rejects a fractional quantity", () => {
    const result = tentInventoryItemSchema.safeParse({
      name: "Chairs",
      category: "CHAIRS",
      totalQuantity: 10.5,
      unitPrice: 5,
    });
    expect(result.success).toBe(false);
  });

  it("rejects a negative unit price", () => {
    const result = tentInventoryItemSchema.safeParse({
      name: "Tables",
      category: "TABLES",
      totalQuantity: 10,
      unitPrice: -1,
    });
    expect(result.success).toBe(false);
  });
});

describe("tentCustomPackageSchema", () => {
  it("accepts a valid custom package with inclusions", () => {
    const result = tentCustomPackageSchema.safeParse({
      name: "Wedding Combo",
      guestCapacity: 300,
      inclusions: ["1 German Hangar", "300 chairs", "30 tables"],
      price: 80000,
    });
    expect(result.success).toBe(true);
  });

  it("defaults inclusions to an empty array", () => {
    const result = tentCustomPackageSchema.safeParse({
      name: "Basic Combo",
      price: 20000,
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.inclusions).toEqual([]);
    }
  });

  it("rejects a package name shorter than 2 characters", () => {
    const result = tentCustomPackageSchema.safeParse({ name: "A", price: 100 });
    expect(result.success).toBe(false);
  });
});

describe("tentHouseConfigSchema", () => {
  it("accepts an empty config and defaults all collections", () => {
    const result = tentHouseConfigSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.tentTypes).toEqual([]);
      expect(result.data.inventory).toEqual([]);
      expect(result.data.customPackages).toEqual([]);
    }
  });

  it("accepts a fully populated config", () => {
    const result = tentHouseConfigSchema.safeParse({
      tentTypes: [
        {
          name: "Pandal",
          type: "PANDAL",
          capacity: { minimum: 0, maximum: 500 },
          price: 25000,
        },
      ],
      inventory: [
        { name: "Plastic chairs", category: "CHAIRS", totalQuantity: 500, unitPrice: 10 },
      ],
      customPackages: [{ name: "Reception Setup", price: 50000 }],
    });
    expect(result.success).toBe(true);
  });
});

describe("updateTentTypeSchema", () => {
  it("accepts a partial update (price only)", () => {
    const result = updateTentTypeSchema.safeParse({ price: 18000 });
    expect(result.success).toBe(true);
  });

  it("still validates fields that are provided", () => {
    const result = updateTentTypeSchema.safeParse({ price: -5 });
    expect(result.success).toBe(false);
  });
});
