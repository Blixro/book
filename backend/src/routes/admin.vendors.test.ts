import request from "supertest";
import { app, prisma } from "../index";
import jwt from "jsonwebtoken";
import { config } from "../config";

// Mock the email service so tests do not attempt real SMTP delivery.
jest.mock("../services/email.service", () => ({
  EmailService: {
    sendVendorApprovalEmail: jest.fn().mockResolvedValue(undefined),
    sendVendorRejectionEmail: jest.fn().mockResolvedValue(undefined),
  },
}));

import { EmailService } from "../services/email.service";

const generateToken = (userId: string, role: string) =>
  jwt.sign({ userId, role }, config.jwt.accessSecret, { expiresIn: "1d" });

const baseAddress = { line1: "1 Test Street", city: "Mumbai", state: "MH", pincode: "400001" };
const baseServiceAreas = [{ type: "CITY", cities: ["Mumbai"] }];
const baseBankDetails = { accountNumber: "000111222333", ifsc: "TEST0001234", accountHolder: "Test" };

/**
 * Creates a vendor (and its backing user account) in the requested status.
 * Returns the created vendor record.
 */
async function createVendor(opts: {
  emailPrefix: string;
  phone: string;
  status?: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  businessName?: string;
}) {
  const user = await prisma.user.create({
    data: {
      email: `${opts.emailPrefix}@vendor-test.com`,
      phone: opts.phone,
      passwordHash: "hashedpassword",
      name: `${opts.emailPrefix} Owner`,
      role: "VENDOR",
      status: "ACTIVE",
      emailVerified: true,
      phoneVerified: true,
    },
  });

  return prisma.vendor.create({
    data: {
      userId: user.id,
      businessName: opts.businessName ?? `${opts.emailPrefix} Events`,
      businessTypes: ["BANQUET_HALL"],
      panNumber: "ABCDE1234F",
      businessAddress: baseAddress,
      serviceAreas: baseServiceAreas,
      bankDetails: baseBankDetails,
      status: opts.status ?? "PENDING",
    },
  });
}

describe("Admin Vendor Approval APIs", () => {
  let adminToken: string;
  let subAdminToken: string;
  let adminUser: any;
  let subAdminUser: any;

  beforeAll(async () => {
    adminUser = await prisma.user.create({
      data: {
        email: "vendor-approval-admin@test.com",
        phone: "+919800000001",
        passwordHash: "hashedpassword",
        name: "Approval Admin",
        role: "ADMIN",
        status: "ACTIVE",
        emailVerified: true,
        phoneVerified: true,
      },
    });
    adminToken = generateToken(adminUser.id, "ADMIN");

    subAdminUser = await prisma.user.create({
      data: {
        email: "vendor-approval-subadmin@test.com",
        phone: "+919800000002",
        passwordHash: "hashedpassword",
        name: "Approval SubAdmin",
        role: "SUB_ADMIN",
        status: "ACTIVE",
        emailVerified: true,
        phoneVerified: true,
      },
    });
    subAdminToken = generateToken(subAdminUser.id, "SUB_ADMIN");
  });

  afterEach(async () => {
    jest.clearAllMocks();
    await prisma.notification.deleteMany({});
    await prisma.escrowWallet.deleteMany({});
    await prisma.vendor.deleteMany({});
    await prisma.user.deleteMany({ where: { role: "VENDOR" } });
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({});
    await prisma.escrowWallet.deleteMany({});
    await prisma.vendor.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.$disconnect();
  });

  describe("GET /api/v1/admin/vendors/pending", () => {
    it("returns only PENDING vendors with pagination metadata", async () => {
      await createVendor({ emailPrefix: "pending-a", phone: "+919811110001", status: "PENDING" });
      await createVendor({ emailPrefix: "pending-b", phone: "+919811110002", status: "PENDING" });
      await createVendor({ emailPrefix: "approved-c", phone: "+919811110003", status: "APPROVED" });

      const response = await request(app)
        .get("/api/v1/admin/vendors/pending")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.total).toBe(2);
      expect(response.body.data.vendors).toHaveLength(2);
      expect(
        response.body.data.vendors.every((v: any) => v.status === "PENDING")
      ).toBe(true);
      expect(response.body.data.page).toBe(1);
      expect(response.body.data.totalPages).toBe(1);
    });

    it("respects page and limit query parameters", async () => {
      for (let i = 0; i < 3; i++) {
        await createVendor({
          emailPrefix: `page-${i}`,
          phone: `+91982200000${i}`,
          status: "PENDING",
        });
      }

      const page1 = await request(app)
        .get("/api/v1/admin/vendors/pending?page=1&limit=2")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(page1.status).toBe(200);
      expect(page1.body.data.vendors).toHaveLength(2);
      expect(page1.body.data.total).toBe(3);
      expect(page1.body.data.totalPages).toBe(2);

      const page2 = await request(app)
        .get("/api/v1/admin/vendors/pending?page=2&limit=2")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(page2.status).toBe(200);
      expect(page2.body.data.vendors).toHaveLength(1);
      expect(page2.body.data.page).toBe(2);
    });

    it("requires authentication", async () => {
      const response = await request(app).get("/api/v1/admin/vendors/pending");
      expect(response.status).toBe(401);
    });
  });

  describe("PUT /api/v1/admin/vendors/:id/approve", () => {
    it("approves the vendor, creates an escrow wallet, and notifies the vendor", async () => {
      const vendor = await createVendor({
        emailPrefix: "to-approve",
        phone: "+919833330001",
        status: "PENDING",
      });

      const response = await request(app)
        .put(`/api/v1/admin/vendors/${vendor.id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe("APPROVED");
      expect(response.body.data.approvalDate).toBeTruthy();

      // Escrow wallet created for the vendor.
      const wallet = await prisma.escrowWallet.findUnique({
        where: { vendorId: vendor.id },
      });
      expect(wallet).not.toBeNull();

      // In-app notification recorded for the vendor's user account.
      const notification = await prisma.notification.findFirst({
        where: { userId: vendor.userId, type: "VENDOR_APPROVED" },
      });
      expect(notification).not.toBeNull();

      // Approval email dispatched.
      expect(EmailService.sendVendorApprovalEmail).toHaveBeenCalledTimes(1);
    });

    it("does not create a duplicate escrow wallet if one already exists", async () => {
      const vendor = await createVendor({
        emailPrefix: "existing-wallet",
        phone: "+919833330002",
        status: "PENDING",
      });
      await prisma.escrowWallet.create({
        data: { vendorId: vendor.id, balance: 100, lockedBalance: 0, currency: "INR" },
      });

      const response = await request(app)
        .put(`/api/v1/admin/vendors/${vendor.id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      const wallets = await prisma.escrowWallet.findMany({
        where: { vendorId: vendor.id },
      });
      expect(wallets).toHaveLength(1);
      // The pre-existing balance is preserved (no overwrite).
      expect(Number(wallets[0].balance)).toBe(100);
    });

    it("returns 404 for a non-existent vendor", async () => {
      const response = await request(app)
        .put("/api/v1/admin/vendors/00000000-0000-0000-0000-000000000000/approve")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(404);
    });

    it("rejects approval of an already-approved vendor", async () => {
      const vendor = await createVendor({
        emailPrefix: "already-approved",
        phone: "+919833330003",
        status: "APPROVED",
      });

      const response = await request(app)
        .put(`/api/v1/admin/vendors/${vendor.id}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(400);
    });

    it("forbids a SUB_ADMIN from approving vendors", async () => {
      const vendor = await createVendor({
        emailPrefix: "subadmin-blocked",
        phone: "+919833330004",
        status: "PENDING",
      });

      const response = await request(app)
        .put(`/api/v1/admin/vendors/${vendor.id}/approve`)
        .set("Authorization", `Bearer ${subAdminToken}`);

      expect(response.status).toBe(403);
    });
  });

  describe("PUT /api/v1/admin/vendors/:id/reject", () => {
    it("rejects the vendor with a reason and notifies the vendor", async () => {
      const vendor = await createVendor({
        emailPrefix: "to-reject",
        phone: "+919844440001",
        status: "PENDING",
      });

      const reason = "Submitted documents are incomplete.";
      const response = await request(app)
        .put(`/api/v1/admin/vendors/${vendor.id}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason });

      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe("REJECTED");
      expect(response.body.data.rejectionReason).toBe(reason);

      const notification = await prisma.notification.findFirst({
        where: { userId: vendor.userId, type: "VENDOR_REJECTED" },
      });
      expect(notification).not.toBeNull();
      expect(notification?.message).toContain(reason);

      expect(EmailService.sendVendorRejectionEmail).toHaveBeenCalledTimes(1);
    });

    it("requires a rejection reason", async () => {
      const vendor = await createVendor({
        emailPrefix: "no-reason",
        phone: "+919844440002",
        status: "PENDING",
      });

      const response = await request(app)
        .put(`/api/v1/admin/vendors/${vendor.id}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: "   " });

      expect(response.status).toBe(400);
    });

    it("returns 404 for a non-existent vendor", async () => {
      const response = await request(app)
        .put("/api/v1/admin/vendors/00000000-0000-0000-0000-000000000000/reject")
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ reason: "Not found" });

      expect(response.status).toBe(404);
    });

    it("forbids a SUB_ADMIN from rejecting vendors", async () => {
      const vendor = await createVendor({
        emailPrefix: "subadmin-reject-blocked",
        phone: "+919844440003",
        status: "PENDING",
      });

      const response = await request(app)
        .put(`/api/v1/admin/vendors/${vendor.id}/reject`)
        .set("Authorization", `Bearer ${subAdminToken}`)
        .send({ reason: "blocked" });

      expect(response.status).toBe(403);
    });
  });
});
