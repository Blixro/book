import request from "supertest";
import { app, prisma } from "../index";
import jwt from "jsonwebtoken";
import { config } from "../config";

// Mock authentication
const generateToken = (userId: string, role: string) => {
  return jwt.sign({ userId, role }, config.jwt.accessSecret, { expiresIn: "1d" });
};

describe("Category Management APIs", () => {
  let adminToken: string;
  let adminUser: any;
  let testCategory: any;
  let testSubCategory: any;

  beforeAll(async () => {
    // Create admin user
    adminUser = await prisma.user.create({
      data: {
        email: "admin@test.com",
        phone: "+919876543210",
        passwordHash: "hashedpassword",
        name: "Admin User",
        role: "ADMIN",
        status: "ACTIVE",
        emailVerified: true,
        phoneVerified: true,
      },
    });

    adminToken = generateToken(adminUser.id, "ADMIN");
  });

  afterAll(async () => {
    // Clean up
    await prisma.subCategory.deleteMany({});
    await prisma.category.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.$disconnect();
  });

  afterEach(async () => {
    // Clean up categories and subcategories after each test
    await prisma.subCategory.deleteMany({});
    await prisma.category.deleteMany({});
  });

  describe("GET /api/v1/categories", () => {
    it("should return all active categories", async () => {
      // Create test categories
      await prisma.category.createMany({
        data: [
          {
            name: "Hotels",
            slug: "hotels",
            description: "Hotel bookings",
            status: "ACTIVE",
            displayOrder: 1,
          },
          {
            name: "Banquet Halls",
            slug: "banquet-halls",
            status: "ACTIVE",
            displayOrder: 2,
          },
        ],
      });

      const response = await request(app).get("/api/v1/categories");

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveLength(2);
      expect(response.body.data[0].name).toBe("Hotels");
    });

    it("should filter categories by status", async () => {
      await prisma.category.createMany({
        data: [
          { name: "Active Category", slug: "active", status: "ACTIVE", displayOrder: 1 },
          { name: "Inactive Category", slug: "inactive", status: "INACTIVE", displayOrder: 2 },
        ],
      });

      const response = await request(app).get("/api/v1/categories?status=ACTIVE");

      expect(response.status).toBe(200);
      expect(response.body.data).toHaveLength(1);
      expect(response.body.data[0].status).toBe("ACTIVE");
    });

    it("should include subcategories when requested", async () => {
      const category = await prisma.category.create({
        data: {
          name: "Hotels",
          slug: "hotels",
          status: "ACTIVE",
          displayOrder: 1,
        },
      });

      await prisma.subCategory.create({
        data: {
          categoryId: category.id,
          name: "Luxury Hotels",
          slug: "luxury",
          status: "ACTIVE",
          displayOrder: 1,
        },
      });

      const response = await request(app).get(
        "/api/v1/categories?includeSubcategories=true"
      );

      expect(response.status).toBe(200);
      expect(response.body.data[0].subCategories).toBeDefined();
      expect(response.body.data[0].subCategories).toHaveLength(1);
    });
  });

  describe("GET /api/v1/categories/:id", () => {
    it("should return a specific category by ID", async () => {
      const category = await prisma.category.create({
        data: {
          name: "Hotels",
          slug: "hotels",
          status: "ACTIVE",
          displayOrder: 1,
        },
      });

      const response = await request(app).get(`/api/v1/categories/${category.id}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Hotels");
    });

    it("should return 404 for non-existent category", async () => {
      const fakeId = "00000000-0000-0000-0000-000000000000";
      const response = await request(app).get(`/api/v1/categories/${fakeId}`);

      expect(response.status).toBe(404);
    });
  });

  describe("GET /api/v1/categories/slug/:slug", () => {
    it("should return a category by slug", async () => {
      await prisma.category.create({
        data: {
          name: "Hotels",
          slug: "hotels",
          status: "ACTIVE",
          displayOrder: 1,
        },
      });

      const response = await request(app).get("/api/v1/categories/slug/hotels");

      expect(response.status).toBe(200);
      expect(response.body.data.slug).toBe("hotels");
    });

    it("should return 404 for non-existent slug", async () => {
      const response = await request(app).get("/api/v1/categories/slug/non-existent");

      expect(response.status).toBe(404);
    });
  });

  describe("POST /api/v1/admin/categories", () => {
    it("should create a new category with valid data", async () => {
      const categoryData = {
        name: "Hotels",
        slug: "hotels",
        description: "Hotel bookings and accommodations",
        icon: "hotel-icon.svg",
        displayOrder: 1,
        status: "ACTIVE",
      };

      const response = await request(app)
        .post("/api/v1/categories/admin/categories")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(categoryData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe("Hotels");
      expect(response.body.data.slug).toBe("hotels");
    });

    it("should reject duplicate slug", async () => {
      await prisma.category.create({
        data: {
          name: "Hotels",
          slug: "hotels",
          status: "ACTIVE",
          displayOrder: 1,
        },
      });

      const response = await request(app)
        .post("/api/v1/categories/admin/categories")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Another Hotels",
          slug: "hotels",
          status: "ACTIVE",
        });

      expect(response.status).toBe(409);
    });

    it("should require authentication", async () => {
      const response = await request(app)
        .post("/api/v1/categories/admin/categories")
        .send({ name: "Test", slug: "test" });

      expect(response.status).toBe(401);
    });

    it("should reject invalid slug format", async () => {
      const response = await request(app)
        .post("/api/v1/categories/admin/categories")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Test Category",
          slug: "Invalid Slug!",
          status: "ACTIVE",
        });

      expect(response.status).toBe(400);
    });
  });

  describe("PUT /api/v1/admin/categories/:id", () => {
    beforeEach(async () => {
      testCategory = await prisma.category.create({
        data: {
          name: "Hotels",
          slug: "hotels",
          status: "ACTIVE",
          displayOrder: 1,
        },
      });
    });

    it("should update category with valid data", async () => {
      const response = await request(app)
        .put(`/api/v1/categories/admin/categories/${testCategory.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({
          name: "Updated Hotels",
          description: "Updated description",
        });

      expect(response.status).toBe(200);
      expect(response.body.data.name).toBe("Updated Hotels");
      expect(response.body.data.description).toBe("Updated description");
    });

    it("should update display order", async () => {
      const response = await request(app)
        .put(`/api/v1/categories/admin/categories/${testCategory.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ displayOrder: 10 });

      expect(response.status).toBe(200);
      expect(response.body.data.displayOrder).toBe(10);
    });

    it("should update status", async () => {
      const response = await request(app)
        .put(`/api/v1/categories/admin/categories/${testCategory.id}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ status: "INACTIVE" });

      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe("INACTIVE");
    });

    it("should return 404 for non-existent category", async () => {
      const fakeId = "00000000-0000-0000-0000-000000000000";
      const response = await request(app)
        .put(`/api/v1/categories/admin/categories/${fakeId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ name: "Updated" });

      expect(response.status).toBe(404);
    });
  });

  describe("DELETE /api/v1/admin/categories/:id", () => {
    beforeEach(async () => {
      testCategory = await prisma.category.create({
        data: {
          name: "Hotels",
          slug: "hotels",
          status: "ACTIVE",
          displayOrder: 1,
        },
      });
    });

    it("should delete category without dependencies", async () => {
      const response = await request(app)
        .delete(`/api/v1/categories/admin/categories/${testCategory.id}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      // Verify deletion
      const category = await prisma.category.findUnique({
        where: { id: testCategory.id },
      });
      expect(category).toBeNull();
    });

    it("should prevent deletion when category has subcategories", async () => {
      await prisma.subCategory.create({
        data: {
          categoryId: testCategory.id,
          name: "Luxury Hotels",
          slug: "luxury",
          status: "ACTIVE",
          displayOrder: 1,
        },
      });

      const response = await request(app)
        .delete(`/api/v1/categories/admin/categories/${testCategory.id}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toContain("subcategories");
    });

    it("should return 404 for non-existent category", async () => {
      const fakeId = "00000000-0000-0000-0000-000000000000";
      const response = await request(app)
        .delete(`/api/v1/categories/admin/categories/${fakeId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(404);
    });
  });

  describe("SubCategory Management", () => {
    beforeEach(async () => {
      testCategory = await prisma.category.create({
        data: {
          name: "Hotels",
          slug: "hotels",
          status: "ACTIVE",
          displayOrder: 1,
        },
      });
    });

    describe("GET /api/v1/categories/:categoryId/subcategories", () => {
      it("should return all subcategories for a category", async () => {
        await prisma.subCategory.createMany({
          data: [
            {
              categoryId: testCategory.id,
              name: "Luxury Hotels",
              slug: "luxury",
              status: "ACTIVE",
              displayOrder: 1,
            },
            {
              categoryId: testCategory.id,
              name: "Budget Hotels",
              slug: "budget",
              status: "ACTIVE",
              displayOrder: 2,
            },
          ],
        });

        const response = await request(app).get(
          `/api/v1/categories/${testCategory.id}/subcategories`
        );

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(2);
      });

      it("should filter subcategories by status", async () => {
        await prisma.subCategory.createMany({
          data: [
            {
              categoryId: testCategory.id,
              name: "Active Sub",
              slug: "active",
              status: "ACTIVE",
              displayOrder: 1,
            },
            {
              categoryId: testCategory.id,
              name: "Inactive Sub",
              slug: "inactive",
              status: "INACTIVE",
              displayOrder: 2,
            },
          ],
        });

        const response = await request(app).get(
          `/api/v1/categories/${testCategory.id}/subcategories?status=ACTIVE`
        );

        expect(response.status).toBe(200);
        expect(response.body.data).toHaveLength(1);
        expect(response.body.data[0].status).toBe("ACTIVE");
      });
    });

    describe("POST /api/v1/admin/categories/:categoryId/subcategories", () => {
      it("should create a new subcategory", async () => {
        const subCategoryData = {
          categoryId: testCategory.id,
          name: "Luxury Hotels",
          slug: "luxury",
          description: "Premium hotel accommodations",
          displayOrder: 1,
          status: "ACTIVE",
        };

        const response = await request(app)
          .post(`/api/v1/categories/admin/categories/${testCategory.id}/subcategories`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send(subCategoryData);

        expect(response.status).toBe(201);
        expect(response.body.data.name).toBe("Luxury Hotels");
        expect(response.body.data.categoryId).toBe(testCategory.id);
      });

      it("should reject duplicate slug within same category", async () => {
        await prisma.subCategory.create({
          data: {
            categoryId: testCategory.id,
            name: "Luxury Hotels",
            slug: "luxury",
            status: "ACTIVE",
            displayOrder: 1,
          },
        });

        const response = await request(app)
          .post(`/api/v1/categories/admin/categories/${testCategory.id}/subcategories`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({
            categoryId: testCategory.id,
            name: "Another Luxury",
            slug: "luxury",
            status: "ACTIVE",
          });

        expect(response.status).toBe(409);
      });
    });

    describe("PUT /api/v1/admin/categories/:categoryId/subcategories/:id", () => {
      beforeEach(async () => {
        testSubCategory = await prisma.subCategory.create({
          data: {
            categoryId: testCategory.id,
            name: "Luxury Hotels",
            slug: "luxury",
            status: "ACTIVE",
            displayOrder: 1,
          },
        });
      });

      it("should update subcategory", async () => {
        const response = await request(app)
          .put(
            `/api/v1/categories/admin/categories/${testCategory.id}/subcategories/${testSubCategory.id}`
          )
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ name: "Updated Luxury Hotels" });

        expect(response.status).toBe(200);
        expect(response.body.data.name).toBe("Updated Luxury Hotels");
      });

      it("should reject update if subcategory belongs to different category", async () => {
        const anotherCategory = await prisma.category.create({
          data: {
            name: "Banquets",
            slug: "banquets",
            status: "ACTIVE",
            displayOrder: 2,
          },
        });

        const response = await request(app)
          .put(
            `/api/v1/categories/admin/categories/${anotherCategory.id}/subcategories/${testSubCategory.id}`
          )
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ name: "Updated" });

        expect(response.status).toBe(400);
      });
    });

    describe("DELETE /api/v1/admin/categories/:categoryId/subcategories/:id", () => {
      beforeEach(async () => {
        testSubCategory = await prisma.subCategory.create({
          data: {
            categoryId: testCategory.id,
            name: "Luxury Hotels",
            slug: "luxury",
            status: "ACTIVE",
            displayOrder: 1,
          },
        });
      });

      it("should delete subcategory", async () => {
        const response = await request(app)
          .delete(
            `/api/v1/categories/admin/categories/${testCategory.id}/subcategories/${testSubCategory.id}`
          )
          .set("Authorization", `Bearer ${adminToken}`);

        expect(response.status).toBe(200);

        // Verify deletion
        const subCategory = await prisma.subCategory.findUnique({
          where: { id: testSubCategory.id },
        });
        expect(subCategory).toBeNull();
      });
    });
  });
});
