import {
  renderTemplate,
  renderGeneric,
  humanizeType,
  formatCurrency,
  formatDate,
  NOTIFICATION_TEMPLATES,
} from "./notificationTemplates";

// ----------------------------------------------------------------------------
// Formatting helpers
// ----------------------------------------------------------------------------

describe("formatting helpers", () => {
  it("formats rupee currency with the ₹ symbol", () => {
    expect(formatCurrency(1000)).toBe("₹1,000");
    expect(formatCurrency("2500.5")).toBe("₹2,500.5");
  });

  it("falls back to ₹0 for non-numeric currency", () => {
    expect(formatCurrency("abc")).toBe("₹0");
    expect(formatCurrency(undefined)).toBe("₹0");
  });

  it("formats a date into a readable form", () => {
    expect(formatDate("2025-08-15")).toMatch(/Aug/);
    expect(formatDate("")).toBe("");
  });

  it("humanizes an EVENT_TYPE token", () => {
    expect(humanizeType("PAYMENT_REMINDER")).toBe("Payment reminder");
    expect(humanizeType("BOOKING_CONFIRMATION")).toBe("Booking confirmation");
  });
});

// ----------------------------------------------------------------------------
// Template registry (Req 20.3): a template per notifiable event
// ----------------------------------------------------------------------------

describe("notification templates", () => {
  const requiredTypes = [
    "BOOKING_CONFIRMATION",
    "PAYMENT_REMINDER",
    "BOOKING_STATUS_UPDATE",
    "QUOTE_RECEIVED",
    "QUOTE_RESPONDED",
    "SITE_VISIT_CONFIRMATION",
    "REVIEW_REMINDER",
    "VENDOR_APPROVAL",
    "VENDOR_REJECTION",
    "PACKAGE_BOOKING_CONFIRMATION",
  ];

  it("defines every required event type", () => {
    for (const type of requiredTypes) {
      expect(NOTIFICATION_TEMPLATES[type]).toBeDefined();
      expect(NOTIFICATION_TEMPLATES[type].defaultChannels.length).toBeGreaterThan(
        0
      );
    }
  });

  it("always includes IN_APP among default channels", () => {
    for (const type of requiredTypes) {
      expect(NOTIFICATION_TEMPLATES[type].defaultChannels).toContain("IN_APP");
    }
  });

  it("renders a complete multi-channel message for every type", () => {
    for (const type of requiredTypes) {
      const rendered = renderTemplate(type, {
        bookingNumber: "BK123",
        serviceName: "Grand Hall",
        eventDate: "2025-08-15",
        totalAmount: 50000,
        amount: 10000,
        milestoneName: "Advance",
        dueDate: "2025-08-01",
        status: "CONFIRMED",
        vendorName: "Acme Events",
        quoteTotal: 25000,
        requestId: "req-1",
        businessName: "Acme Events",
        reason: "Incomplete documents",
        packageName: "Wedding Combo",
        serviceCount: 3,
        visitDate: "2025-07-20",
        timeRange: "10am-12pm",
      });

      expect(rendered.type).toBe(type);
      expect(rendered.title).toBeTruthy();
      expect(rendered.message).toBeTruthy();
      expect(rendered.emailSubject).toBeTruthy();
      expect(rendered.emailHtml).toContain("<html>");
      expect(rendered.smsText).toBeTruthy();
      expect(rendered.pushTitle).toBeTruthy();
      expect(rendered.pushBody).toBeTruthy();
    }
  });

  it("embeds key data into the booking confirmation copy", () => {
    const rendered = renderTemplate("BOOKING_CONFIRMATION", {
      bookingNumber: "BK999",
      serviceName: "Royal Banquet",
      eventDate: "2025-12-01",
      totalAmount: 120000,
    });
    expect(rendered.message).toContain("BK999");
    expect(rendered.message).toContain("Royal Banquet");
    expect(rendered.emailHtml).toContain("₹1,20,000");
  });

  it("includes the amount and due date in payment reminders", () => {
    const rendered = renderTemplate("PAYMENT_REMINDER", {
      bookingNumber: "BK500",
      milestoneName: "Final Payment",
      amount: 15000,
      dueDate: "2025-09-10",
    });
    expect(rendered.smsText).toContain("₹15,000");
    expect(rendered.title).toBe("Payment reminder");
  });
});

// ----------------------------------------------------------------------------
// Generic fallback (never throws for an unknown type)
// ----------------------------------------------------------------------------

describe("renderTemplate fallback", () => {
  it("falls back to a generic template for an unknown type", () => {
    const rendered = renderTemplate("SOME_NEW_EVENT", {
      message: "Hello world",
    });
    expect(rendered.type).toBe("SOME_NEW_EVENT");
    expect(rendered.message).toBe("Hello world");
    expect(rendered.title).toBe("Some new event");
  });

  it("renderGeneric humanizes the type when no title supplied", () => {
    const rendered = renderGeneric("WIDGET_UPDATED", {});
    expect(rendered.title).toBe("Widget updated");
    expect(rendered.emailHtml).toContain("Widget updated");
  });
});
