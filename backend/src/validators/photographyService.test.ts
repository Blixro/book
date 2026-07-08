import {
  photographyPackageSchema,
  photographyEquipmentSchema,
  photographyDeliveryTimelinesSchema,
  photographyGallerySchema,
  photographyConfigSchema,
  updatePhotographyPackageSchema,
  updatePhotographyGallerySchema,
} from "./photographyService";

/**
 * Unit tests for the photography service validation schemas.
 *
 * Covers Requirement 3.23 (photography service management): bookable shoot
 * packages (pre-wedding / wedding / candid / drone), studio equipment,
 * delivery timeline commitments, and sample photo galleries. The schemas are
 * pure (no DB / network) so they can be exercised in isolation.
 */

describe("photographyPackageSchema", () => {
  const valid = {
    name: "Classic Wedding",
    type: "WEDDING" as const,
    durationHours: 8,
    price: 50000,
  };

  it("accepts a valid wedding package", () => {
    const result = photographyPackageSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it.each(["PRE_WEDDING", "WEDDING", "CANDID", "DRONE"])(
    "accepts the %s package type",
    (type) => {
      const result = photographyPackageSchema.safeParse({ ...valid, type });
      expect(result.success).toBe(true);
    }
  );

  it("defaults photographerCount to 1 and arrays to empty", () => {
    const result = photographyPackageSchema.safeParse(valid);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.photographerCount).toBe(1);
      expect(result.data.deliverables).toEqual([]);
      expect(result.data.inclusions).toEqual([]);
    }
  });

  it("accepts deliverables and inclusions when provided", () => {
    const result = photographyPackageSchema.safeParse({
      ...valid,
      deliverables: ["300 edited photos", "1 cinematic film"],
      inclusions: ["Pre-wedding shoot", "Premium album"],
    });
    expect(result.success).toBe(true);
  });

  it("rejects an unsupported package type", () => {
    const result = photographyPackageSchema.safeParse({
      ...valid,
      type: "BIRTHDAY",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a package name shorter than 2 characters", () => {
    const result = photographyPackageSchema.safeParse({ ...valid, name: "A" });
    expect(result.success).toBe(false);
  });

  it("rejects a non-positive duration", () => {
    const result = photographyPackageSchema.safeParse({
      ...valid,
      durationHours: 0,
    });
    expect(result.success).toBe(false);
  });

  it("rejects a negative price", () => {
    const result = photographyPackageSchema.safeParse({ ...valid, price: -1 });
    expect(result.success).toBe(false);
  });

  it("rejects a fractional photographer count", () => {
    const result = photographyPackageSchema.safeParse({
      ...valid,
      photographerCount: 1.5,
    });
    expect(result.success).toBe(false);
  });

  it("rejects fewer than one photographer", () => {
    const result = photographyPackageSchema.safeParse({
      ...valid,
      photographerCount: 0,
    });
    expect(result.success).toBe(false);
  });
});

describe("photographyEquipmentSchema", () => {
  it.each(["CAMERA", "LENS", "DRONE", "LIGHTING", "AUDIO", "STABILIZER"])(
    "accepts the %s equipment category",
    (category) => {
      const result = photographyEquipmentSchema.safeParse({
        name: `${category} kit`,
        category,
        quantity: 2,
      });
      expect(result.success).toBe(true);
    }
  );

  it("defaults category to OTHER and quantity to 1", () => {
    const result = photographyEquipmentSchema.safeParse({ name: "Tripod" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.category).toBe("OTHER");
      expect(result.data.quantity).toBe(1);
    }
  });

  it("rejects an empty equipment name", () => {
    const result = photographyEquipmentSchema.safeParse({ name: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a fractional quantity", () => {
    const result = photographyEquipmentSchema.safeParse({
      name: "Camera",
      category: "CAMERA",
      quantity: 2.5,
    });
    expect(result.success).toBe(false);
  });

  it("rejects a quantity below 1", () => {
    const result = photographyEquipmentSchema.safeParse({
      name: "Drone",
      category: "DRONE",
      quantity: 0,
    });
    expect(result.success).toBe(false);
  });
});

describe("photographyDeliveryTimelinesSchema", () => {
  it("accepts a full set of timeline commitments", () => {
    const result = photographyDeliveryTimelinesSchema.safeParse({
      editedPhotosDays: 21,
      rawPhotosDays: 7,
      albumDays: 45,
      videoDays: 30,
      teaserDays: 3,
    });
    expect(result.success).toBe(true);
  });

  it("accepts an empty object (all timelines optional)", () => {
    const result = photographyDeliveryTimelinesSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it("rejects a negative timeline", () => {
    const result = photographyDeliveryTimelinesSchema.safeParse({
      editedPhotosDays: -1,
    });
    expect(result.success).toBe(false);
  });

  it("rejects a fractional timeline", () => {
    const result = photographyDeliveryTimelinesSchema.safeParse({
      albumDays: 10.5,
    });
    expect(result.success).toBe(false);
  });
});

describe("photographyGallerySchema", () => {
  const valid = {
    title: "Candid Highlights",
    category: "CANDID",
    coverPhoto: "https://cdn.example.com/cover.jpg",
    images: [
      { url: "https://cdn.example.com/1.jpg", caption: "Ceremony" },
      { url: "https://cdn.example.com/2.jpg" },
    ],
  };

  it("accepts a valid sample gallery", () => {
    const result = photographyGallerySchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("defaults images to an empty array", () => {
    const result = photographyGallerySchema.safeParse({ title: "Empty" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.images).toEqual([]);
    }
  });

  it("rejects an empty gallery title", () => {
    const result = photographyGallerySchema.safeParse({ ...valid, title: "" });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid cover photo URL", () => {
    const result = photographyGallerySchema.safeParse({
      ...valid,
      coverPhoto: "not-a-url",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an invalid image URL", () => {
    const result = photographyGallerySchema.safeParse({
      ...valid,
      images: [{ url: "not-a-url" }],
    });
    expect(result.success).toBe(false);
  });
});

describe("photographyConfigSchema (full replace)", () => {
  it("accepts an empty config and applies defaults", () => {
    const result = photographyConfigSchema.safeParse({});
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.packages).toEqual([]);
      expect(result.data.equipment).toEqual([]);
      expect(result.data.deliveryTimelines).toEqual({});
      expect(result.data.galleries).toEqual([]);
    }
  });

  it("accepts a fully populated config", () => {
    const result = photographyConfigSchema.safeParse({
      packages: [
        { name: "Pre-Wedding Shoot", type: "PRE_WEDDING", durationHours: 4, price: 20000 },
        { name: "Drone Coverage", type: "DRONE", durationHours: 2, price: 15000 },
      ],
      equipment: [
        { name: "Canon R5", category: "CAMERA", quantity: 2 },
        { name: "DJI Mavic", category: "DRONE", quantity: 1 },
      ],
      deliveryTimelines: { editedPhotosDays: 21, albumDays: 45 },
      galleries: [
        {
          title: "Wedding Gallery",
          images: [{ url: "https://cdn.example.com/w1.jpg" }],
        },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejects a config containing an invalid package", () => {
    const result = photographyConfigSchema.safeParse({
      packages: [{ name: "Bad", type: "WEDDING", durationHours: -1, price: 100 }],
    });
    expect(result.success).toBe(false);
  });
});

describe("updatePhotographyPackageSchema", () => {
  it("allows a partial update of just the price", () => {
    const result = updatePhotographyPackageSchema.safeParse({ price: 60000 });
    expect(result.success).toBe(true);
  });

  it("still validates fields that are provided", () => {
    const result = updatePhotographyPackageSchema.safeParse({ price: -1 });
    expect(result.success).toBe(false);
  });
});

describe("updatePhotographyGallerySchema", () => {
  it("allows a partial update of just the title", () => {
    const result = updatePhotographyGallerySchema.safeParse({
      title: "Renamed Gallery",
    });
    expect(result.success).toBe(true);
  });

  it("still validates fields that are provided", () => {
    const result = updatePhotographyGallerySchema.safeParse({ coverPhoto: "nope" });
    expect(result.success).toBe(false);
  });
});
