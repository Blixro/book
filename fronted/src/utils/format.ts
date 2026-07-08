// Formatting helpers shared across the user web app.

export const formatCurrency = (amount?: number | null): string => {
  if (amount == null || Number.isNaN(amount)) return "₹0";
  return `₹${Number(amount).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
};

export const formatDate = (value?: string | Date | null): string => {
  if (!value) return "N/A";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "N/A";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

export const formatDateTime = (value?: string | Date | null): string => {
  if (!value) return "N/A";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "N/A";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const apiErrorMessage = (err: unknown, fallback = "Something went wrong"): string => {
  const e = err as { response?: { data?: { message?: string } }; message?: string };
  return e?.response?.data?.message || e?.message || fallback;
};

export const statusBadgeClass = (status?: string): string => {
  switch (status) {
    case "CONFIRMED":
    case "PAID":
    case "ACCEPTED":
    case "COMPLETED":
      return "badge-success";
    case "PENDING":
    case "PARTIAL":
    case "REQUESTED":
    case "QUOTED":
    case "NEGOTIATING":
      return "badge-warning";
    case "CANCELLED":
    case "REJECTED":
    case "FAILED":
    case "OVERDUE":
    case "DISPUTED":
    case "NO_SHOW":
      return "badge-danger";
    default:
      return "badge-info";
  }
};
