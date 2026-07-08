import {
  createSalonServiceSchema,
  updateSalonServiceSchema,
} from "./salonService";

describe("salonService validators", () => {
  describe("createSalonServiceSchema", () => {
    it("accepts a fixed-price (non-negotiable) service", () => {
      const result = createSalonServiceSchema.safeParse({
        name: "Classic Haircut",
        category: "HAIR",
        description: "A standard haircut",
        durationMinutes: 45,
        price: 500,
      });
      expect(result.success).toBe(true);
    });

    it("defaults negotiable to false", () => {
      const result = createSalonServiceSchema.safeParse({
        name: "Facial",
        category: "FACIAL",
        durationMinutes: 60,
        price: 1200,
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.negotiable).toBe(false);
      }
    });

    it("accepts a negotiable service with a valid price range", () => {
      const result = createSalonServiceSchema.safeParse({
        name: "Bridal Makeup",
        category: "BRIDAL",
        durationMinutes: 180,
        negotiable: true,
        priceRange: { min: 15000, max: 40000 },
      });
      expect(result.success).toBe(true);
    });

    it("rejects a negotiable service without a price range", () => {
      const result = createSalonServiceSchema.safeParse({
        name: "Bridal Makeup",
        category: "BRIDAL",
        durationMinutes: 180,
        negotiable: true,
      });
      expect(result.success).toBe(false);
    });

    it("rejects a negotiable service that also supplies a fixed price", () => {
      const result = createSalonServiceSchema.safeParse({
        name: "Party Makeup",
        category: "PARTY",
        durationMinutes: 90,
        negotiable: true,
        price: 3000,
        priceRange: { min: 2000, max: 5000 },
      });
      expect(result.success).toBe(false);
    });

    it("rejects a non-negotiable service without a fixed price", () => {
      const result = createSalonServiceSchema.safeParse({
        name: "Manicure",
        category: "NAIL_ART",
        durationMinutes: 30,
      });
      expect(result.success).toBe(false);
    });

    it("rejects a non-negotiable service that supplies a price range", () => {
      const result = createSalonServiceSchema.safeParse({
        name: "Manicure",
        category: "NAIL_ART",
        durationMinutes: 30,
        priceRange: { min: 200, max: 500 },
      });
      expect(result.success).toBe(false);
    });

    it("rejects a price range where max is less than min", () => {
      const result = createSalonServiceSchema.safeParse({
        name: "Mehendi",
        category: "MEHENDI",
        durationMinutes: 120,
        negotiable: true,
        priceRange: { min: 5000, max: 1000 },
      });
      expect(result.success).toBe(false);
    });

    it("rejects an unknown category", () => {
      const result = createSalonServiceSchema.safeParse({
        name: "Mystery",
        category: "UNKNOWN",
        durationMinutes: 30,
        price: 100,
      });
      expect(result.success).toBe(false);
    });

    it("rejects non-positive durations", () => {
      const result = createSalonServiceSchema.safeParse({
        name: "Zero Duration",
        category: "REGULAR",
        durationMinutes: 0,
        price: 100,
      });
      expect(result.success).toBe(false);
    });
  });

  describe("updateSalonServiceSchema", () => {
    it("allows a partial update of just the name", () => {
      const result = updateSalonServiceSchema.safeParse({
        name: "Updated Name",
      });
      expect(result.success).toBe(true);
    });

    it("allows updating just the duration", () => {
      const result = updateSalonServiceSchema.safeParse({
        durationMinutes: 75,
      });
      expect(result.success).toBe(true);
    });

    it("enforces pricing rules when negotiable is part of the patch", () => {
      const result = updateSalonServiceSchema.safeParse({
        negotiable: true,
        price: 500,
      });
      expect(result.success).toBe(false);
    });

    it("rejects supplying both price and priceRange together", () => {
      const result = updateSalonServiceSchema.safeParse({
        price: 500,
        priceRange: { min: 100, max: 900 },
      });
      expect(result.success).toBe(false);
    });

    it("allows switching to negotiable with a valid range", () => {
      const result = updateSalonServiceSchema.safeParse({
        negotiable: true,
        priceRange: { min: 1000, max: 5000 },
      });
      expect(result.success).toBe(true);
    });
  });
});
