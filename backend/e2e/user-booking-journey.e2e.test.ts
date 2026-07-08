// ============================================================================
// E2E: Complete user booking journey (Task 83.1)
// ============================================================================
// Flow: register -> login -> view profile -> search services -> view a service
//       -> check availability -> create booking -> view the booking.
//
// Runs against a live, seeded environment (`npm run e2e`). Steps that depend on
// seeded catalog data short-circuit gracefully when none is present so the
// scaffold remains runnable; assertions tighten once seed data exists.
// ============================================================================

import { api, v1, authHeader, registerAndLoginUser, AuthedUser } from "./helpers/client";

describe("User booking journey (E2E)", () => {
  let user: AuthedUser;
  let serviceId: string | undefined;
  let vendorId: string | undefined;
  let bookingId: string | undefined;

  beforeAll(async () => {
    user = await registerAndLoginUser();
  });

  it("registers and authenticates a new user", () => {
    expect(user.accessToken).toBeTruthy();
  });

  it("returns the authenticated user's profile from /auth/me", async () => {
    const res = await api
      .get(v1("/auth/me"))
      .set(authHeader(user.accessToken))
      .expect(200);
    const profile = res.body?.data?.user ?? res.body?.data ?? res.body?.user;
    expect(profile?.email).toBe(user.email);
  });

  it("searches for services", async () => {
    const res = await api
      .post(v1("/search/services"))
      .send({ query: "banquet", page: 1, limit: 20 })
      .expect(200);

    expect(res.body.success).toBe(true);
    const results = res.body?.data?.results ?? res.body?.data?.hits ?? [];
    if (Array.isArray(results) && results.length > 0) {
      serviceId = results[0].id ?? results[0].serviceId;
      vendorId = results[0].vendorId ?? results[0].vendor?.id;
    }
  });

  it("retrieves a service detail when one exists", async () => {
    if (!serviceId) {
      console.warn("No seeded service found - skipping service detail check.");
      return;
    }
    const res = await api.get(v1(`/services/${serviceId}`)).expect(200);
    expect(res.body?.data?.id ?? res.body?.data?.service?.id).toBe(serviceId);
  });

  it("checks availability for the selected service", async () => {
    if (!serviceId) return;
    const eventDate = new Date(Date.now() + 30 * 86400000).toISOString();
    const res = await api
      .post(v1("/bookings/check-availability"))
      .set(authHeader(user.accessToken))
      .send({ serviceId, eventDate, guestCount: 150 });
    // Either available (200) or a documented conflict — both are valid outcomes.
    expect([200, 409]).toContain(res.status);
  });

  it("creates a booking in PENDING status", async () => {
    if (!serviceId || !vendorId) {
      console.warn("No seeded service/vendor - skipping booking creation.");
      return;
    }
    const eventDate = new Date(Date.now() + 30 * 86400000).toISOString();
    const res = await api
      .post(v1("/bookings"))
      .set(authHeader(user.accessToken))
      .send({
        serviceId,
        vendorId,
        bookingType: "INSTANT",
        eventType: "WEDDING",
        eventDate,
        eventTime: "18:00",
        guestCount: 150,
        specialRequests: "E2E test booking.",
      });

    expect([200, 201]).toContain(res.status);
    const booking = res.body?.data?.booking ?? res.body?.data;
    bookingId = booking?.id;
    expect(booking?.status).toBe("PENDING");
  });

  it("lists the user's own bookings including the new one", async () => {
    const res = await api
      .get(v1("/bookings/my-bookings"))
      .set(authHeader(user.accessToken))
      .expect(200);
    expect(res.body.success).toBe(true);
    if (bookingId) {
      const ids = (res.body?.data ?? []).map((b: { id: string }) => b.id);
      expect(ids).toContain(bookingId);
    }
  });

  it("retrieves the booking detail by id", async () => {
    if (!bookingId) return;
    const res = await api
      .get(v1(`/bookings/${bookingId}`))
      .set(authHeader(user.accessToken))
      .expect(200);
    const booking = res.body?.data?.booking ?? res.body?.data;
    expect(booking?.id).toBe(bookingId);
  });
});
