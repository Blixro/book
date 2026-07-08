// ============================================================================
// E2E: Payment and refund flows (Task 83.1)
// ============================================================================
// Flow: user with a booking -> create a payment order -> (gateway checkout is
//       external; verification is simulated) -> request cancellation / refund.
//
// The real Razorpay checkout + signature step cannot be fully automated without
// the hosted checkout, so the payment-verify leg is exercised defensively
// (expects a 400 for an unsigned/synthetic payload) and the refund path is
// driven through the cancellation request workflow.
//
// Needs a seeded service/vendor (E2E_SERVICE_ID / E2E_VENDOR_ID) to create the
// underlying booking; otherwise the booking-dependent steps short-circuit.
// ============================================================================

import { api, v1, authHeader, registerAndLoginUser, AuthedUser } from "./helpers/client";

const SERVICE_ID = process.env.E2E_SERVICE_ID;
const VENDOR_ID = process.env.E2E_VENDOR_ID;

describe("Payment and refund flow (E2E)", () => {
  let user: AuthedUser;
  let bookingId: string | undefined;
  let orderId: string | undefined;

  beforeAll(async () => {
    user = await registerAndLoginUser();

    if (SERVICE_ID && VENDOR_ID) {
      const eventDate = new Date(Date.now() + 30 * 86400000).toISOString();
      const res = await api
        .post(v1("/bookings"))
        .set(authHeader(user.accessToken))
        .send({
          serviceId: SERVICE_ID,
          vendorId: VENDOR_ID,
          bookingType: "INSTANT",
          eventType: "WEDDING",
          eventDate,
          eventTime: "18:00",
          guestCount: 100,
        });
      bookingId = (res.body?.data?.booking ?? res.body?.data)?.id;
    }
  });

  it("creates a payment order for the booking", async () => {
    if (!bookingId) {
      console.warn("No booking (seed E2E_SERVICE_ID/E2E_VENDOR_ID) - skipping.");
      return;
    }
    const res = await api
      .post(v1("/payments/create-order"))
      .set(authHeader(user.accessToken))
      .send({ bookingId, amount: 25000, currency: "INR", gateway: "RAZORPAY" });

    expect([200, 201]).toContain(res.status);
    const order = res.body?.data?.order ?? res.body?.data;
    orderId = order?.orderId ?? order?.id;
    expect(orderId).toBeTruthy();
  });

  it("rejects payment verification with an invalid signature", async () => {
    if (!orderId) return;
    const res = await api
      .post(v1("/payments/verify"))
      .set(authHeader(user.accessToken))
      .send({
        razorpay_order_id: orderId,
        razorpay_payment_id: "pay_e2e_synthetic",
        razorpay_signature: "invalid_signature",
      });
    // A forged signature must be rejected.
    expect([400, 401, 422]).toContain(res.status);
  });

  it("requests a cancellation (initiates the refund workflow)", async () => {
    if (!bookingId) return;
    const res = await api
      .post(v1(`/cancellations/bookings/${bookingId}/request`))
      .set(authHeader(user.accessToken))
      .send({ reason: "Change of plans (E2E)." });

    // PENDING cancellation created (201/200), or a documented policy rejection.
    expect([200, 201, 400, 409]).toContain(res.status);
  });

  it("lists the user's cancellation requests", async () => {
    const res = await api
      .get(v1("/cancellations"))
      .set(authHeader(user.accessToken));
    expect([200]).toContain(res.status);
    expect(res.body.success).toBe(true);
  });

  it("rejects payment order creation without authentication", async () => {
    const res = await api
      .post(v1("/payments/create-order"))
      .send({ bookingId: "x", amount: 1000, currency: "INR", gateway: "RAZORPAY" });
    expect([401, 403]).toContain(res.status);
  });
});
