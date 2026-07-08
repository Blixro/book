import {
  banquetPricingSchema,
  calculateBanquetPrice,
  seatingLayoutSchema,
  seatingLayoutsSchema,
  type BanquetPricing,
} from "./banquetHall";

// ============================================
// BANQUET PRICING TESTS (task 16.4)
// ============================================
// Covers the three pricing models, time-slot-based pricing, buffer time
// between bookings and additional charges (DJ, extra hours, decorations).

describe("banquetPricingSchema", () => {
  describe("pricing models", () => {
    it("accepts PER_PLATE with veg and non-veg rates", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "PER_PLATE",
        perPlateVeg: 800,
        perPlateNonVeg: 1100,
      });
      expect(result.success).toBe(true);
    });

    it("accepts PER_PLATE with only one plate rate", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "PER_PLATE",
        perPlateVeg: 800,
      });
      expect(result.success).toBe(true);
    });

    it("rejects PER_PLATE when neither plate rate is provided", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "PER_PLATE",
      });
      expect(result.success).toBe(false);
    });

    it("accepts HALL_RENT with a flat rent amount", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: 50000,
      });
      expect(result.success).toBe(true);
    });

    it("rejects HALL_RENT when hallRent is missing", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
      });
      expect(result.success).toBe(false);
    });

    it("accepts FULL_PACKAGE with a package price", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "FULL_PACKAGE",
        packagePrice: 250000,
      });
      expect(result.success).toBe(true);
    });

    it("rejects FULL_PACKAGE when packagePrice is missing", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "FULL_PACKAGE",
      });
      expect(result.success).toBe(false);
    });

    it("rejects an unknown pricing model", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "PER_HEAD",
        hallRent: 1000,
      });
      expect(result.success).toBe(false);
    });

    it("rejects negative rate amounts", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: -1,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("time-slot-based pricing", () => {
    it("accepts morning, evening and full-day slots with buffer time", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: 40000,
        timeSlots: [
          {
            name: "MORNING",
            startTime: "09:00",
            endTime: "14:00",
            price: 30000,
            bufferTime: 2,
          },
          {
            name: "EVENING",
            startTime: "18:00",
            endTime: "23:00",
            price: 50000,
          },
          {
            name: "FULL_DAY",
            startTime: "09:00",
            endTime: "23:00",
            price: 90000,
          },
        ],
      });
      expect(result.success).toBe(true);
      if (result.success) {
        // bufferTime defaults to 0 when omitted on a slot
        expect(result.data.timeSlots[1].bufferTime).toBe(0);
      }
    });

    it("defaults timeSlots to an empty array", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "FULL_PACKAGE",
        packagePrice: 100000,
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.timeSlots).toEqual([]);
      }
    });

    it("rejects an invalid clock time format", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: 40000,
        timeSlots: [
          { name: "MORNING", startTime: "9am", endTime: "14:00", price: 100 },
        ],
      });
      expect(result.success).toBe(false);
    });

    it("rejects an unknown slot name", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: 40000,
        timeSlots: [
          { name: "NIGHT", startTime: "20:00", endTime: "23:00", price: 100 },
        ],
      });
      expect(result.success).toBe(false);
    });
  });

  describe("buffer time between bookings", () => {
    it("defaults bufferTimeMinutes to 0", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: 40000,
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.bufferTimeMinutes).toBe(0);
      }
    });

    it("accepts a positive integer buffer time", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: 40000,
        bufferTimeMinutes: 90,
      });
      expect(result.success).toBe(true);
    });

    it("rejects a non-integer buffer time", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: 40000,
        bufferTimeMinutes: 1.5,
      });
      expect(result.success).toBe(false);
    });

    it("rejects a negative buffer time", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: 40000,
        bufferTimeMinutes: -10,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("additional charges", () => {
    it("accepts DJ, extra-hours and decoration charges", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: 40000,
        additionalCharges: [
          { name: "DJ Night", category: "DJ", type: "FLAT", amount: 15000 },
          {
            name: "Extra Hour",
            category: "EXTRA_HOURS",
            type: "PER_HOUR",
            amount: 5000,
          },
          {
            name: "Floral Decor",
            category: "DECORATION",
            type: "FLAT",
            amount: 20000,
          },
        ],
      });
      expect(result.success).toBe(true);
    });

    it("defaults charge category to OTHER and type to FLAT", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: 40000,
        additionalCharges: [{ name: "Valet", amount: 3000 }],
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.additionalCharges[0].category).toBe("OTHER");
        expect(result.data.additionalCharges[0].type).toBe("FLAT");
      }
    });

    it("rejects a charge with a negative amount", () => {
      const result = banquetPricingSchema.safeParse({
        pricingModel: "HALL_RENT",
        hallRent: 40000,
        additionalCharges: [{ name: "DJ", amount: -1 }],
      });
      expect(result.success).toBe(false);
    });
  });
});

describe("calculateBanquetPrice", () => {
  it("computes PER_PLATE total from guest count and veg rate", () => {
    const pricing: BanquetPricing = banquetPricingSchema.parse({
      pricingModel: "PER_PLATE",
      perPlateVeg: 800,
      perPlateNonVeg: 1100,
    });
    expect(calculateBanquetPrice(pricing, { guestCount: 100 })).toBe(80000);
  });

  it("uses the non-veg rate when nonVeg is requested", () => {
    const pricing: BanquetPricing = banquetPricingSchema.parse({
      pricingModel: "PER_PLATE",
      perPlateVeg: 800,
      perPlateNonVeg: 1100,
    });
    expect(calculateBanquetPrice(pricing, { guestCount: 100, nonVeg: true })).toBe(
      110000
    );
  });

  it("returns the flat amount for HALL_RENT", () => {
    const pricing: BanquetPricing = banquetPricingSchema.parse({
      pricingModel: "HALL_RENT",
      hallRent: 50000,
    });
    expect(calculateBanquetPrice(pricing)).toBe(50000);
  });

  it("returns the package price for FULL_PACKAGE", () => {
    const pricing: BanquetPricing = banquetPricingSchema.parse({
      pricingModel: "FULL_PACKAGE",
      packagePrice: 250000,
    });
    expect(calculateBanquetPrice(pricing)).toBe(250000);
  });

  it("adds the matching time-slot price", () => {
    const pricing: BanquetPricing = banquetPricingSchema.parse({
      pricingModel: "HALL_RENT",
      hallRent: 40000,
      timeSlots: [
        { name: "EVENING", startTime: "18:00", endTime: "23:00", price: 10000 },
      ],
    });
    expect(calculateBanquetPrice(pricing, { slot: "EVENING" })).toBe(50000);
  });

  it("adds flat add-ons and per-hour extra hours", () => {
    const pricing: BanquetPricing = banquetPricingSchema.parse({
      pricingModel: "HALL_RENT",
      hallRent: 40000,
      additionalCharges: [
        { name: "DJ Night", category: "DJ", type: "FLAT", amount: 15000 },
        {
          name: "Extra Hour",
          category: "EXTRA_HOURS",
          type: "PER_HOUR",
          amount: 5000,
        },
      ],
    });
    const total = calculateBanquetPrice(pricing, {
      addOns: ["DJ Night", "Extra Hour"],
      extraHours: 3,
    });
    // 40000 base + 15000 DJ + (5000 * 3) extra hours
    expect(total).toBe(70000);
  });

  it("ignores add-ons that are not selected", () => {
    const pricing: BanquetPricing = banquetPricingSchema.parse({
      pricingModel: "HALL_RENT",
      hallRent: 40000,
      additionalCharges: [
        { name: "DJ Night", category: "DJ", type: "FLAT", amount: 15000 },
      ],
    });
    expect(calculateBanquetPrice(pricing, { addOns: [] })).toBe(40000);
  });

  it("is safe with partial/empty options (contributes 0)", () => {
    const pricing: BanquetPricing = banquetPricingSchema.parse({
      pricingModel: "PER_PLATE",
      perPlateVeg: 800,
    });
    // No guest count -> base contributes 0
    expect(calculateBanquetPrice(pricing)).toBe(0);
  });
});

// ============================================
// SEATING LAYOUT TESTS (task 16.6)
// ============================================
// Covers the 5+ supported layout types, per-layout guest capacity and
// optional layout diagram uploads.

describe("seatingLayoutSchema", () => {
  const baseLayout = {
    name: "Round Table Setup",
    type: "ROUND_TABLE" as const,
    capacity: 200,
  };

  describe("layout types", () => {
    // All 5 supported layout types must be accepted.
    const supportedTypes = [
      "CLUSTER",
      "ROUND_TABLE",
      "THEATRE",
      "U_SHAPE",
      "CLASSROOM",
    ] as const;

    it.each(supportedTypes)("accepts the %s layout type", (type) => {
      const result = seatingLayoutSchema.safeParse({
        ...baseLayout,
        name: `${type} layout`,
        type,
      });
      expect(result.success).toBe(true);
    });

    it("supports 5 or more distinct layout types", () => {
      expect(new Set(supportedTypes).size).toBeGreaterThanOrEqual(5);
    });

    it("rejects an unknown layout type", () => {
      const result = seatingLayoutSchema.safeParse({
        ...baseLayout,
        type: "BANQUET_STYLE",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("per-layout capacity", () => {
    it("stores the capacity for the layout", () => {
      const result = seatingLayoutSchema.safeParse({
        ...baseLayout,
        capacity: 350,
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.capacity).toBe(350);
      }
    });

    it("rejects a missing capacity", () => {
      const result = seatingLayoutSchema.safeParse({
        name: "No capacity",
        type: "THEATRE",
      });
      expect(result.success).toBe(false);
    });

    it("rejects a negative capacity", () => {
      const result = seatingLayoutSchema.safeParse({
        ...baseLayout,
        capacity: -5,
      });
      expect(result.success).toBe(false);
    });

    it("rejects a non-integer capacity", () => {
      const result = seatingLayoutSchema.safeParse({
        ...baseLayout,
        capacity: 120.5,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("layout diagram uploads", () => {
    it("accepts a valid diagram URL", () => {
      const result = seatingLayoutSchema.safeParse({
        ...baseLayout,
        diagram: "https://cdn.example.com/layouts/round-table.png",
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.diagram).toBe(
          "https://cdn.example.com/layouts/round-table.png"
        );
      }
    });

    it("treats the diagram as optional", () => {
      const result = seatingLayoutSchema.safeParse(baseLayout);
      expect(result.success).toBe(true);
    });

    it("rejects an invalid diagram URL", () => {
      const result = seatingLayoutSchema.safeParse({
        ...baseLayout,
        diagram: "not-a-url",
      });
      expect(result.success).toBe(false);
    });
  });

  it("requires a non-empty layout name", () => {
    const result = seatingLayoutSchema.safeParse({
      ...baseLayout,
      name: "",
    });
    expect(result.success).toBe(false);
  });
});

describe("seatingLayoutsSchema", () => {
  it("accepts multiple layouts of different types with their own capacities", () => {
    const result = seatingLayoutsSchema.safeParse({
      layouts: [
        { name: "Cluster", type: "CLUSTER", capacity: 150 },
        { name: "Round", type: "ROUND_TABLE", capacity: 200 },
        { name: "Theatre", type: "THEATRE", capacity: 400 },
        { name: "U Shape", type: "U_SHAPE", capacity: 60 },
        { name: "Classroom", type: "CLASSROOM", capacity: 120 },
      ],
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.layouts).toHaveLength(5);
    }
  });

  it("requires at least one layout", () => {
    const result = seatingLayoutsSchema.safeParse({ layouts: [] });
    expect(result.success).toBe(false);
  });

  it("rejects when a layout in the array is invalid", () => {
    const result = seatingLayoutsSchema.safeParse({
      layouts: [
        { name: "Round", type: "ROUND_TABLE", capacity: 200 },
        { name: "Bad", type: "INVALID", capacity: 100 },
      ],
    });
    expect(result.success).toBe(false);
  });
});
