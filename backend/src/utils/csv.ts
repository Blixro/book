/**
 * CSV serialization utility (Task 74 — Data export).
 *
 * Converts an array of flat objects into RFC-4180-style CSV text. Values that
 * contain commas, quotes, or newlines are quoted and internal quotes are
 * doubled. Nested objects/arrays are JSON-stringified so the output is always a
 * single safe cell.
 */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";

  // Union of all keys across rows so sparse objects still align columns.
  const headerSet = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) headerSet.add(key);
  }
  const headers = Array.from(headerSet);

  const escape = (val: unknown): string => {
    if (val === null || val === undefined) return "";
    const s =
      typeof val === "object" ? JSON.stringify(val) : String(val);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h])).join(","));
  }
  return lines.join("\n");
}
