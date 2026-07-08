import {
  createDecorationPackageSchema,
  updateDecorationPackageSchema,
} from "./decorationPackage";

describe("decorationPackage validators", () => {
  describe("createDecorationPackageSchema", () => {
    const baseValid = {
      name: "Royal Wedding Decor",
      tier: "PREMIUM" as const,
      inclusions: ["flowers", "lighting", "stage setup", "entry gate"],
      price: 75000,
    };

    it("accepts a fully specified package with setup time and photos", () => {
      const result = createDecorationPackageSchema.safeParse({
        ...baseValid,
        description: "Premium floral decoration for grand weddings",
        setupTime: 240,
        photos: [
          { url: "https://cdn.example.com/decor/1.jpg", order: 0 },
          {
            url: "https://cdn.example.com/decor/2.jpg",
            thumbnail: "https://cdn.example.com/decor/2-thumb.jpg",
            caption: "Stage view",
            order: 1,
          },
        ],
      });
      expect(result.success).toBe(true);
    });

    it.each(["BASIC", "STANDARD", "PREMIUM", "LUXURY"] as const)(
      "accepts the %s tier",
      (tier) => {
        const result = createDecorationPackageSchema.safeParse({
          ...baseValid,
          tier,
        });
        expect(result.success).toBe(true);
      }
    );

    it("rejects an unsupported tier", () => {
      const result = createDecorationPackageSchema.safeParse({
        ...baseValid,
        tier: "DELUXE",
      });
      expect(result.success).toBe(false);
    });

    it("defaults photos to an empty array when omitted", () => {
      const result = createDecorationPackageSchema.safeParse(baseValid);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.photos).toEqual([]);
      }
    });

    it("requires at least one inclusion", () => {
      const result = createDecorationPackageSchema.safeParse({
        ...baseValid,
        inclusions: [],
      });
      expect(result.success).toBe(false);
    });

    it("rejects empty inclusion strings", () => {
      const result = createDecorationPackageSchema.safeParse({
        ...baseValid,
        inclusions: ["flowers", ""],
      });
      expect(result.success).toBe(false);
    });

    it("rejects a non-positive price", () => {
      const result = createDecorationPackageSchema.safeParse({
        ...baseValid,
        price: 0,
      });
      expect(result.success).toBe(false);
    });

    it("rejects a negative setup time", () => {
      const result = createDecorationPackageSchema.safeParse({
        ...baseValid,
        setupTime: -30,
      });
      expect(result.success).toBe(false);
    });

    it("rejects a non-integer setup time", () => {
      const result = createDecorationPackageSchema.safeParse({
        ...baseValid,
        setupTime: 45.5,
      });
      expect(result.success).toBe(false);
    });

    it("rejects a photo with an invalid URL", () => {
      const result = createDecorationPackageSchema.safeParse({
        ...baseValid,
        photos: [{ url: "not-a-url" }],
      });
      expect(result.success).toBe(false);
    });

    it("rejects a name that is too short", () => {
      const result = createDecorationPackageSchema.safeParse({
        ...baseValid,
        name: "A",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("updateDecorationPackageSchema", () => {
    it("allows a partial update of just the tier", () => {
      const result = updateDecorationPackageSchema.safeParse({
        tier: "LUXURY",
      });
      expect(result.success).toBe(true);
    });

    it("allows updating just the setup time", () => {
      const result = updateDecorationPackageSchema.safeParse({
        setupTime: 120,
      });
      expect(result.success).toBe(true);
    });

    it("allows replacing the photo gallery", () => {
      const result = updateDecorationPackageSchema.safeParse({
        photos: [{ url: "https://cdn.example.com/decor/new.jpg" }],
      });
      expect(result.success).toBe(true);
    });

    it("still enforces a non-empty inclusions list when provided", () => {
      const result = updateDecorationPackageSchema.safeParse({
        inclusions: [],
      });
      expect(result.success).toBe(false);
    });

    it("still rejects a non-positive price when provided", () => {
      const result = updateDecorationPackageSchema.safeParse({
        price: -100,
      });
      expect(result.success).toBe(false);
    });
  });
});
