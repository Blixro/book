import {
  cateringMenuSchema,
  updateCateringMenuSchema,
  cateringLiveCounterSchema,
  updateCateringLiveCounterSchema,
  cateringBeveragePackageSchema,
  updateCateringBeveragePackageSchema,
  cateringConfigSchema,
} from "./cateringService";

// ----------------------------------------------------------------------------
// Catering reuses a banquet-hall-style menu system stored as JSON on the owning
// Service. These tests lock in the per-plate pricing / minimum order rules, the
// live counter shape and the beverage package shape.
// ----------------------------------------------------------------------------

describe("cateringService validators", () => {
  describe("cateringMenuSchema (per-plate menus)", () => {
    const baseMenu = {
      name: "Royal Veg Thali",
      type: "VEG" as const,
      perPlatePrice: 850,
    };

    it("accepts a per-plate menu with categorized items", () => {
      const result = cateringMenuSchema.safeParse({
        ...baseMenu,
        minimumOrder: 100,
        categories: [
          {
            name: "Starters",
            items: [
              {
                name: "Paneer Tikka",
                dietaryTags: ["vegetarian"],
                spiceLevel: 3,
                servingStyle: "BUFFET",
              },
            ],
          },
        ],
        photos: ["https://cdn.example.com/menu.jpg"],
      });
      expect(result.success).toBe(true);
    });

    it("defaults minimumOrder to 1 and servingStyle to BUFFET", () => {
      const result = cateringMenuSchema.safeParse({
        ...baseMenu,
        categories: [{ name: "Mains", items: [{ name: "Dal Makhani" }] }],
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.minimumOrder).toBe(1);
        expect(result.data.categories[0].items[0].servingStyle).toBe("BUFFET");
      }
    });

    it("rejects a negative per-plate price", () => {
      const result = cateringMenuSchema.safeParse({
        ...baseMenu,
        perPlatePrice: -1,
      });
      expect(result.success).toBe(false);
    });

    it("rejects a minimum order below 1", () => {
      const result = cateringMenuSchema.safeParse({
        ...baseMenu,
        minimumOrder: 0,
      });
      expect(result.success).toBe(false);
    });

    it("rejects an unsupported menu type", () => {
      const result = cateringMenuSchema.safeParse({
        ...baseMenu,
        type: "FUSION",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("updateCateringMenuSchema", () => {
    it("allows a partial update of just the per-plate price", () => {
      const result = updateCateringMenuSchema.safeParse({ perPlatePrice: 999 });
      expect(result.success).toBe(true);
    });
  });

  describe("cateringLiveCounterSchema", () => {
    it("accepts a live counter with items and staffing", () => {
      const result = cateringLiveCounterSchema.safeParse({
        name: "Live Dosa Counter",
        items: ["Masala Dosa", "Plain Dosa"],
        price: 150,
        staffRequired: 2,
        minimumOrder: 50,
      });
      expect(result.success).toBe(true);
    });

    it("defaults staffRequired to 0", () => {
      const result = cateringLiveCounterSchema.safeParse({
        name: "Chaat Counter",
        price: 120,
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.staffRequired).toBe(0);
      }
    });

    it("rejects a negative price", () => {
      const result = cateringLiveCounterSchema.safeParse({
        name: "Pasta Counter",
        price: -50,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("updateCateringLiveCounterSchema", () => {
    it("allows a partial update of just the price", () => {
      const result = updateCateringLiveCounterSchema.safeParse({ price: 200 });
      expect(result.success).toBe(true);
    });
  });

  describe("cateringBeveragePackageSchema", () => {
    it("accepts a beverage package with per-guest pricing", () => {
      const result = cateringBeveragePackageSchema.safeParse({
        name: "Welcome Mocktails",
        type: "MOCKTAILS",
        items: ["Virgin Mojito", "Blue Lagoon"],
        pricePerGuest: 90,
      });
      expect(result.success).toBe(true);
    });

    it("defaults type to MIXED", () => {
      const result = cateringBeveragePackageSchema.safeParse({
        name: "Drinks Package",
        pricePerGuest: 60,
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.type).toBe("MIXED");
      }
    });

    it("rejects a negative per-guest price", () => {
      const result = cateringBeveragePackageSchema.safeParse({
        name: "Juices",
        pricePerGuest: -1,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("updateCateringBeveragePackageSchema", () => {
    it("allows a partial update of just the price", () => {
      const result = updateCateringBeveragePackageSchema.safeParse({
        pricePerGuest: 75,
      });
      expect(result.success).toBe(true);
    });
  });

  describe("cateringConfigSchema (full replace)", () => {
    it("accepts an empty config and applies array defaults", () => {
      const result = cateringConfigSchema.safeParse({});
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.menus).toEqual([]);
        expect(result.data.liveCounters).toEqual([]);
        expect(result.data.beveragePackages).toEqual([]);
        expect(result.data.cuisines).toEqual([]);
        expect(result.data.dietaryOptions).toEqual([]);
      }
    });

    it("accepts a fully populated config", () => {
      const result = cateringConfigSchema.safeParse({
        menus: [{ name: "Premium Veg", type: "VEG", perPlatePrice: 1200 }],
        liveCounters: [{ name: "Paan Counter", price: 40 }],
        beveragePackages: [{ name: "Soft Drinks", pricePerGuest: 50 }],
        cuisines: ["North Indian", "Chinese"],
        dietaryOptions: ["Jain", "Vegan"],
      });
      expect(result.success).toBe(true);
    });
  });
});
