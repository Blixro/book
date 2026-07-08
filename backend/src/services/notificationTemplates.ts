/**
 * ============================================================================
 * NOTIFICATION TEMPLATES  (Task 41.3 — Requirement 20.3)
 * ============================================================================
 *
 * One template per notifiable platform event. Each template declares its
 * default delivery channels and renders the multi-channel content:
 *
 *   - title / message : the in-app notification center copy
 *   - emailSubject / emailHtml : the email (wrapped in a branded layout)
 *   - smsText : a short plain-text SMS body
 *   - pushTitle / pushBody : the mobile push alert
 *
 * Templates are pure functions of their `data` variables, so they have no IO
 * and are trivial to unit test. Unknown event types fall back to a generic
 * template so a dispatch never fails for a missing template.
 *
 * Covered events (Req 20.3):
 *   BOOKING_CONFIRMATION, PAYMENT_REMINDER, BOOKING_STATUS_UPDATE,
 *   QUOTE_RECEIVED, QUOTE_RESPONDED, SITE_VISIT_CONFIRMATION, REVIEW_REMINDER,
 *   VENDOR_APPROVAL, VENDOR_REJECTION, PACKAGE_BOOKING_CONFIRMATION.
 * ============================================================================
 */

import type { NotificationChannel } from "@prisma/client";
import { config } from "../config";

type Data = Record<string, unknown>;

export interface RenderedMessage {
  type: string;
  title: string;
  message: string;
  emailSubject: string;
  emailHtml: string;
  smsText: string;
  pushTitle: string;
  pushBody: string;
}

export interface NotificationTemplate {
  /** Channels used when the caller does not override them. */
  defaultChannels: NotificationChannel[];
  /** Render the multi-channel content from the supplied data variables. */
  render: (data: Data) => Omit<RenderedMessage, "type">;
}

// ----------------------------------------------------------------------------
// Formatting helpers
// ----------------------------------------------------------------------------

function str(data: Data, key: string, fallback = ""): string {
  const v = data[key];
  return v === undefined || v === null ? fallback : String(v);
}

/** Format a number as Indian Rupee currency. */
export function formatCurrency(value: unknown): string {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return "₹0";
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** Format a date value as a readable date (e.g. "15 Aug 2025"). */
export function formatDate(value: unknown): string {
  if (!value) return "";
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Wrap body HTML in the shared branded email layout. */
export function emailLayout(opts: {
  heading: string;
  accent?: string;
  bodyHtml: string;
  ctaText?: string;
  ctaUrl?: string;
}): string {
  const accent = opts.accent ?? "#4F46E5";
  const cta =
    opts.ctaText && opts.ctaUrl
      ? `<p style="text-align:center;">
           <a href="${opts.ctaUrl}" style="display:inline-block;padding:12px 24px;background-color:${accent};color:#fff;text-decoration:none;border-radius:5px;margin:20px 0;">${opts.ctaText}</a>
         </p>`
      : "";
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background-color: ${accent}; color: white; padding: 20px; text-align: center; }
    .content { padding: 20px; background-color: #f9f9f9; }
    .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
    .detail { padding: 4px 0; }
    .detail strong { color: #111; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header"><h1>${opts.heading}</h1></div>
    <div class="content">
      ${opts.bodyHtml}
      ${cta}
    </div>
    <div class="footer">
      <p>&copy; ${new Date().getFullYear()} ApnaDemand. All rights reserved.</p>
    </div>
  </div>
</body>
</html>`;
}

const FE = config.urls.frontend;

// ----------------------------------------------------------------------------
// Template registry (Req 20.3)
// ----------------------------------------------------------------------------

export const NOTIFICATION_TEMPLATES: Record<string, NotificationTemplate> = {
  // --- Booking confirmation -------------------------------------------------
  BOOKING_CONFIRMATION: {
    defaultChannels: ["IN_APP", "EMAIL", "SMS"],
    render: (data) => {
      const bookingNumber = str(data, "bookingNumber");
      const serviceName = str(data, "serviceName", "your service");
      const eventDate = formatDate(data.eventDate);
      const total = formatCurrency(data.totalAmount);
      const title = "Booking confirmed";
      const message = `Your booking ${bookingNumber} for ${serviceName} on ${eventDate} is confirmed.`;
      return {
        title,
        message,
        smsText: `Booking Confirmed! #${bookingNumber} for ${serviceName} on ${eventDate}. View: ${FE}/bookings`,
        pushTitle: title,
        pushBody: message,
        emailSubject: `Booking Confirmed - ${bookingNumber}`,
        emailHtml: emailLayout({
          heading: "Booking Confirmed 🎉",
          accent: "#10B981",
          bodyHtml: `
            <p>Great news! Your booking is confirmed.</p>
            <div class="detail"><strong>Booking #:</strong> ${bookingNumber}</div>
            <div class="detail"><strong>Service:</strong> ${serviceName}</div>
            <div class="detail"><strong>Event date:</strong> ${eventDate}</div>
            <div class="detail"><strong>Total amount:</strong> ${total}</div>`,
          ctaText: "View Booking",
          ctaUrl: `${FE}/bookings`,
        }),
      };
    },
  },

  // --- Payment reminder (3 days before milestone due) -----------------------
  PAYMENT_REMINDER: {
    defaultChannels: ["IN_APP", "EMAIL", "SMS"],
    render: (data) => {
      const bookingNumber = str(data, "bookingNumber");
      const milestoneName = str(data, "milestoneName", "a payment milestone");
      const amount = formatCurrency(data.amount);
      const dueDate = formatDate(data.dueDate);
      const title = "Payment reminder";
      const message = `${amount} for "${milestoneName}" on booking ${bookingNumber} is due on ${dueDate}.`;
      return {
        title,
        message,
        smsText: `Payment Reminder: ${amount} due on ${dueDate} for booking ${bookingNumber}. Pay: ${FE}/payments`,
        pushTitle: title,
        pushBody: `${amount} due on ${dueDate}`,
        emailSubject: `Payment Reminder - ${amount} due ${dueDate}`,
        emailHtml: emailLayout({
          heading: "Upcoming Payment",
          accent: "#F59E0B",
          bodyHtml: `
            <p>This is a friendly reminder that a payment milestone is due soon.</p>
            <div class="detail"><strong>Booking #:</strong> ${bookingNumber}</div>
            <div class="detail"><strong>Milestone:</strong> ${milestoneName}</div>
            <div class="detail"><strong>Amount due:</strong> ${amount}</div>
            <div class="detail"><strong>Due date:</strong> ${dueDate}</div>
            <p>Pay early to avoid late fees and earn early-payment discounts.</p>`,
          ctaText: "Pay Now",
          ctaUrl: `${FE}/payments`,
        }),
      };
    },
  },

  // --- Booking status update ------------------------------------------------
  BOOKING_STATUS_UPDATE: {
    defaultChannels: ["IN_APP", "EMAIL"],
    render: (data) => {
      const bookingNumber = str(data, "bookingNumber");
      const status = str(data, "status");
      const title = "Booking status updated";
      const message = `Your booking ${bookingNumber} is now ${status}.`;
      return {
        title,
        message,
        smsText: `Booking ${bookingNumber} status: ${status}. ${FE}/bookings`,
        pushTitle: title,
        pushBody: message,
        emailSubject: `Booking ${bookingNumber} - ${status}`,
        emailHtml: emailLayout({
          heading: "Booking Update",
          bodyHtml: `
            <p>Your booking status has changed.</p>
            <div class="detail"><strong>Booking #:</strong> ${bookingNumber}</div>
            <div class="detail"><strong>New status:</strong> ${status}</div>`,
          ctaText: "View Booking",
          ctaUrl: `${FE}/bookings`,
        }),
      };
    },
  },

  // --- Quote received (vendor sent a quote to the user) ---------------------
  QUOTE_RECEIVED: {
    defaultChannels: ["IN_APP", "EMAIL", "SMS"],
    render: (data) => {
      const vendorName = str(data, "vendorName", "a vendor");
      const total = formatCurrency(data.quoteTotal);
      const requestId = str(data, "requestId");
      const title = "New quote received";
      const message = `${vendorName} sent you a quote of ${total}.`;
      return {
        title,
        message,
        smsText: `New quote from ${vendorName}: ${total}. View: ${FE}/quotes/${requestId}`,
        pushTitle: title,
        pushBody: message,
        emailSubject: `New Quote Received - ${total}`,
        emailHtml: emailLayout({
          heading: "You've Got a Quote",
          bodyHtml: `
            <p><strong>${vendorName}</strong> has responded to your request with a quote.</p>
            <div class="detail"><strong>Quote total:</strong> ${total}</div>
            <p>Review the details and accept, reject or counter the offer.</p>`,
          ctaText: "View Quote",
          ctaUrl: `${FE}/quotes/${requestId}`,
        }),
      };
    },
  },

  // --- Quote responded (the other party countered/accepted/rejected) --------
  QUOTE_RESPONDED: {
    defaultChannels: ["IN_APP", "EMAIL"],
    render: (data) => {
      const party = str(data, "party", "The other party");
      const action = str(data, "action", "responded to");
      const total = formatCurrency(data.quoteTotal);
      const requestId = str(data, "requestId");
      const title = "Quote updated";
      const message = `${party} ${action} the quote (${total}).`;
      return {
        title,
        message,
        smsText: `${party} ${action} your quote (${total}). ${FE}/quotes/${requestId}`,
        pushTitle: title,
        pushBody: message,
        emailSubject: `Quote ${action} - ${total}`,
        emailHtml: emailLayout({
          heading: "Quote Negotiation Update",
          bodyHtml: `
            <p><strong>${party}</strong> has ${action} the quote.</p>
            <div class="detail"><strong>Latest total:</strong> ${total}</div>`,
          ctaText: "View Quote",
          ctaUrl: `${FE}/quotes/${requestId}`,
        }),
      };
    },
  },

  // --- Site visit confirmation ----------------------------------------------
  SITE_VISIT_CONFIRMATION: {
    defaultChannels: ["IN_APP", "EMAIL", "SMS"],
    render: (data) => {
      const serviceName = str(data, "serviceName", "the venue");
      const visitDate = formatDate(data.visitDate);
      const timeRange = str(data, "timeRange");
      const slot = [visitDate, timeRange].filter(Boolean).join(", ");
      const title = "Site visit confirmed";
      const message = `Your site visit for ${serviceName} is confirmed for ${slot}.`;
      return {
        title,
        message,
        smsText: `Site visit confirmed: ${serviceName} on ${slot}. ${FE}/site-visits`,
        pushTitle: title,
        pushBody: message,
        emailSubject: `Site Visit Confirmed - ${serviceName}`,
        emailHtml: emailLayout({
          heading: "Site Visit Confirmed",
          accent: "#10B981",
          bodyHtml: `
            <p>Your site visit has been confirmed.</p>
            <div class="detail"><strong>Service:</strong> ${serviceName}</div>
            <div class="detail"><strong>When:</strong> ${slot}</div>`,
          ctaText: "View Details",
          ctaUrl: `${FE}/site-visits`,
        }),
      };
    },
  },

  // --- Review reminder ------------------------------------------------------
  REVIEW_REMINDER: {
    defaultChannels: ["IN_APP", "EMAIL"],
    render: (data) => {
      const serviceName = str(data, "serviceName", "your recent booking");
      const bookingNumber = str(data, "bookingNumber");
      const title = "How was your experience?";
      const message = `Share a review for ${serviceName} (booking ${bookingNumber}).`;
      return {
        title,
        message,
        smsText: `How was ${serviceName}? Leave a review: ${FE}/bookings/${bookingNumber}/review`,
        pushTitle: title,
        pushBody: message,
        emailSubject: `Rate your experience - ${serviceName}`,
        emailHtml: emailLayout({
          heading: "Tell us how it went",
          bodyHtml: `
            <p>We'd love to hear about your experience with <strong>${serviceName}</strong>.</p>
            <p>Your review helps other customers and the vendor improve.</p>`,
          ctaText: "Write a Review",
          ctaUrl: `${FE}/bookings/${bookingNumber}/review`,
        }),
      };
    },
  },

  // --- Vendor approval ------------------------------------------------------
  VENDOR_APPROVAL: {
    defaultChannels: ["IN_APP", "EMAIL", "SMS"],
    render: (data) => {
      const businessName = str(data, "businessName", "your business");
      const title = "Vendor account approved";
      const message = `Your vendor account for ${businessName} has been approved.`;
      return {
        title,
        message,
        smsText: `Approved! Your ApnaDemand vendor account for ${businessName} is live. ${FE}/vendor/dashboard`,
        pushTitle: title,
        pushBody: message,
        emailSubject: "Your Vendor Account is Approved - ApnaDemand",
        emailHtml: emailLayout({
          heading: "Vendor Account Approved 🎉",
          accent: "#10B981",
          bodyHtml: `
            <p>Congratulations! Your vendor application for <strong>${businessName}</strong> has been approved.</p>
            <p>You can now list services, manage bookings and start receiving customers.</p>`,
          ctaText: "Go to Dashboard",
          ctaUrl: `${FE}/vendor/dashboard`,
        }),
      };
    },
  },

  // --- Vendor rejection -----------------------------------------------------
  VENDOR_REJECTION: {
    defaultChannels: ["IN_APP", "EMAIL"],
    render: (data) => {
      const businessName = str(data, "businessName", "your business");
      const reason = str(data, "reason", "Please contact support for details.");
      const title = "Vendor application update";
      const message = `Your vendor application for ${businessName} was not approved.`;
      return {
        title,
        message,
        smsText: `Your ApnaDemand vendor application for ${businessName} was not approved. Reason: ${reason}`,
        pushTitle: title,
        pushBody: message,
        emailSubject: "Vendor Application Update - ApnaDemand",
        emailHtml: emailLayout({
          heading: "Vendor Application Update",
          accent: "#EF4444",
          bodyHtml: `
            <p>After reviewing your vendor application for <strong>${businessName}</strong>, we are unable to approve it at this time.</p>
            <div class="detail"><strong>Reason:</strong> ${reason}</div>
            <p>You are welcome to address the issues above and reapply.</p>`,
        }),
      };
    },
  },

  // --- Package booking confirmation (Task 40.3) -----------------------------
  PACKAGE_BOOKING_CONFIRMATION: {
    defaultChannels: ["IN_APP", "EMAIL", "SMS"],
    render: (data) => {
      const bookingNumber = str(data, "bookingNumber");
      const packageName = str(data, "packageName", "your package");
      const serviceCount = str(data, "serviceCount", "multiple");
      const eventDate = formatDate(data.eventDate);
      const total = formatCurrency(data.totalAmount);
      const title = "Package booking confirmed";
      const message = `Your package "${packageName}" (${serviceCount} services) is booked under ${bookingNumber} for ${eventDate}.`;
      return {
        title,
        message,
        smsText: `Package booked! #${bookingNumber} - ${packageName} on ${eventDate}. ${FE}/bookings`,
        pushTitle: title,
        pushBody: message,
        emailSubject: `Package Booking Confirmed - ${bookingNumber}`,
        emailHtml: emailLayout({
          heading: "Package Booked 🎉",
          accent: "#10B981",
          bodyHtml: `
            <p>Your multi-service package booking is confirmed.</p>
            <div class="detail"><strong>Booking #:</strong> ${bookingNumber}</div>
            <div class="detail"><strong>Package:</strong> ${packageName}</div>
            <div class="detail"><strong>Services:</strong> ${serviceCount}</div>
            <div class="detail"><strong>Event date:</strong> ${eventDate}</div>
            <div class="detail"><strong>Total amount:</strong> ${total}</div>`,
          ctaText: "View Booking",
          ctaUrl: `${FE}/bookings`,
        }),
      };
    },
  },
};

// ----------------------------------------------------------------------------
// Generic fallback + renderer
// ----------------------------------------------------------------------------

/** Convert an EVENT_TYPE token into a readable title ("Event type"). */
export function humanizeType(type: string): string {
  const lower = type.replace(/_/g, " ").toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** Generic template used when no specific template exists for a type. */
export function renderGeneric(type: string, data: Data): RenderedMessage {
  const title = str(data, "title", humanizeType(type));
  const message = str(data, "message", title);
  return {
    type,
    title,
    message,
    smsText: message,
    pushTitle: title,
    pushBody: message,
    emailSubject: title,
    emailHtml: emailLayout({ heading: title, bodyHtml: `<p>${message}</p>` }),
  };
}

/**
 * Render a notification for the given type and data. Falls back to a generic
 * template (never throws) so a missing template cannot break dispatch.
 */
export function renderTemplate(type: string, data: Data): RenderedMessage {
  const template = NOTIFICATION_TEMPLATES[type];
  if (!template) {
    return renderGeneric(type, data);
  }
  return { type, ...template.render(data) };
}
