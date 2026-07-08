// Shared formatting helpers used across admin pages.

/** Format a number as Indian-Rupee currency, e.g. ₹1,23,456. */
export function formatCurrency(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** Format a number with Indian grouping. */
export function formatNumber(value: number | string | null | undefined): string {
  return Number(value ?? 0).toLocaleString("en-IN");
}

/** Short date, e.g. 30 Jun 2026. */
export function formatDate(value: string | number | Date | null | undefined): string {
  if (!value) return "N/A";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "N/A";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Date + time, e.g. 30 Jun 2026, 14:05. */
export function formatDateTime(value: string | number | Date | null | undefined): string {
  if (!value) return "N/A";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "N/A";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Tailwind badge class for a status string (booking / vendor / generic). */
export function statusBadgeClass(status: string | null | undefined): string {
  const s = (status ?? "").toUpperCase();
  const map: Record<string, string> = {
    ACTIVE: "badge-success",
    APPROVED: "badge-success",
    COMPLETED: "badge-success",
    PAID: "badge-success",
    CONFIRMED: "badge-success",
    PENDING: "badge-warning",
    IN_PROGRESS: "badge-info",
    PROCESSING: "badge-info",
    PARTIAL: "badge-warning",
    INACTIVE: "badge-warning",
    DISPUTED: "badge-danger",
    REJECTED: "badge-danger",
    SUSPENDED: "badge-danger",
    CANCELLED: "badge-danger",
    BLOCKED: "badge-danger",
    FAILED: "badge-danger",
    FLAGGED: "badge-danger",
    HIDDEN: "badge-danger",
  };
  return map[s] || "badge-info";
}

/**
 * Trigger a client-side download of CSV text.
 * Used by report pages for "Export" buttons.
 */
export function downloadCsv(filename: string, csv: string): void {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/** Build a CSV string from an array of flat row objects. */
export function rowsToCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown): string => {
    const s = val == null ? "" : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    headers.join(","),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(",")),
  ].join("\n");
}

/** ISO string for `daysAgo` days before now (used for report date ranges). */
export function isoDaysAgo(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}
