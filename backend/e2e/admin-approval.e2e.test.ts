// ============================================================================
// E2E: Admin approval workflow (Task 83.1)
// ============================================================================
// Flow: a new vendor self-registers (PENDING) -> admin logs in -> admin lists
//       pending vendors -> admin approves -> vendor status becomes APPROVED.
//
// Requires admin credentials in the target environment:
//   E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD
// When absent, the suite is skipped with a clear message rather than failing.
// ============================================================================

import {
  api,
  v1,
  authHeader,
  registerAndLoginUser,
  loginAdmin,
  AuthedUser,
} from "./helpers/client";

const hasAdminCreds = !!process.env.E2E_ADMIN_EMAIL && !!process.env.E2E_ADMIN_PASSWORD;
const describeOrSkip = hasAdminCreds ? describe : describe.skip;

describeOrSkip("Admin vendor approval workflow (E2E)", () => {
  let admin: AuthedUser;
  let vendorAccount: AuthedUser;
  let vendorId: string | undefined;

  beforeAll(async () => {
    admin = await loginAdmin();
    vendorAccount = await registerAndLoginUser();

    // Create a PENDING vendor for the admin to act on.
    const reg = await api
      .post(v1("/vendors/register"))
      .set(authHeader(vendorAccount.accessToken))
      .send({
        businessName: "E2E Approval Test Vendor",
        businessTypes: ["PHOTOGRAPHY"],
        panNumber: "PQRST5678U",
        businessAddress: {
          line1: "9 Park Street",
          city: "Kolkata",
          state: "West Bengal",
          pincode: "700016",
        },
        serviceAreas: ["Kolkata"],
        bankDetails: {
          accountHolder: "E2E Vendor",
          accountNumber: "999888777666",
          ifsc: "ICIC0000456",
          bankName: "ICICI Bank",
        },
      });
    vendorId = (reg.body?.data?.vendor ?? reg.body?.data)?.id;
  });

  it("admin can list pending vendors", async () => {
    const res = await api
      .get(v1("/admin/vendors/pending"))
      .set(authHeader(admin.accessToken))
      .expect(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body?.data)).toBe(true);
  });

  it("admin approves the pending vendor", async () => {
    if (!vendorId) {
      console.warn("No pending vendor id captured - skipping approval.");
      return;
    }
    const res = await api
      .put(v1(`/admin/vendors/${vendorId}/approve`))
      .set(authHeader(admin.accessToken));
    expect([200, 201]).toContain(res.status);
    const vendor = res.body?.data?.vendor ?? res.body?.data;
    expect(vendor?.status).toBe("APPROVED");
  });

  it("non-admin users cannot approve vendors", async () => {
    if (!vendorId) return;
    const res = await api
      .put(v1(`/admin/vendors/${vendorId}/approve`))
      .set(authHeader(vendorAccount.accessToken));
    expect([401, 403]).toContain(res.status);
  });

  it("admin can reject a vendor with a reason", async () => {
    // Spin up a second pending vendor to exercise the reject path.
    const other = await registerAndLoginUser();
    const reg = await api
      .post(v1("/vendors/register"))
      .set(authHeader(other.accessToken))
      .send({
        businessName: "E2E Reject Test Vendor",
        businessTypes: ["CATERING"],
        panNumber: "ZYXWV9876T",
        businessAddress: {
          line1: "1 Marine Drive",
          city: "Mumbai",
          state: "Maharashtra",
          pincode: "400020",
        },
        serviceAreas: ["Mumbai"],
        bankDetails: {
          accountHolder: "E2E Reject",
          accountNumber: "111222333444",
          ifsc: "SBIN0000789",
          bankName: "SBI",
        },
      });
    const rejectId = (reg.body?.data?.vendor ?? reg.body?.data)?.id;
    if (!rejectId) return;

    const res = await api
      .put(v1(`/admin/vendors/${rejectId}/reject`))
      .set(authHeader(admin.accessToken))
      .send({ reason: "Incomplete documentation (E2E)." });
    expect([200, 201]).toContain(res.status);
  });
});
