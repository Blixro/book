// Small formatting helpers shared across the Vendor Panel.

/** Format a number as Indian Rupees (₹1,23,456). Falls back to ₹0. */
export function formatCurrency(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  if (Number.isNaN(n)) return "₹0";
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** Format an ISO date as a readable Indian date (12 Jan 2026). */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Format an ISO datetime as date + time. */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** ISO date (YYYY-MM-DD) for an input[type=date], in local time. */
export function toInputDate(value: string | Date | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

/** Title-case an UPPER_SNAKE enum value for display (DJ_MUSIC -> Dj Music). */
export function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  return value
    .toLowerCase()
    .split(/[_\s]+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Number of whole days between now and a future date (negative if past). */
export function daysUntil(value: string | Date | null | undefined): number {
  if (!value) return 0;
  const d = new Date(value).getTime();
  if (Number.isNaN(d)) return 0;
  return Math.ceil((d - Date.now()) / (1000 * 60 * 60 * 24));
}

/** Map a status string to a `badge-*` class (best-effort, safe default). */
export function statusBadgeClass(status: string | undefined): string {
  switch ((status || "").toUpperCase()) {
    case "CONFIRMED":
    case "ACTIVE":
    case "COMPLETED":
    case "PAID":
    case "ACCEPTED":
    case "APPROVED":
      return "badge-success";
    case "PENDING":
    case "QUOTED":
    case "NEGOTIATING":
    case "PROCESSING":
    case "PARTIAL":
    case "IN_PROGRESS":
    case "DRAFT":
      return "badge-warning";
    case "CANCELLED":
    case "REJECTED":
    case "FAILED":
    case "EXPIRED":
    case "DISPUTED":
    case "INACTIVE":
      return "badge-danger";
    default:
      return "badge-info";
  }
}
