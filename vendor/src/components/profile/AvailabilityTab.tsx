import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { availabilityApi, serviceApi, vendorApi } from "../../services/api";
import { formatDate, toInputDate } from "../../utils/format";
import { Spinner, EmptyState, Modal, Field } from "../ui";
import MonthCalendar from "../MonthCalendar";
import type { AvailabilityBlock, ServiceSummary } from "../../types";

// 60 — Availability calendar management. The vendor selects one of their
// services, sees blocked dates rendered on a month calendar, and can block or
// unblock date ranges (maps onto POST/DELETE /availability/block).

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

/** Inclusive list of YYYY-MM-DD dates spanned by a DATE block. */
function expandRange(startIso: string, endIso?: string): string[] {
  const start = new Date(startIso);
  const end = endIso ? new Date(endIso) : start;
  const out: string[] = [];
  const d = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (d.getTime() <= end.getTime()) {
    out.push(toInputDate(d));
    d.setDate(d.getDate() + 1);
  }
  return out;
}

export default function AvailabilityTab() {
  const [services, setServices] = useState<ServiceSummary[]>([]);
  const [serviceId, setServiceId] = useState("");
  const [blocks, setBlocks] = useState<AvailabilityBlock[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [loadingBlocks, setLoadingBlocks] = useState(false);

  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<"DATE" | "RECURRING_WEEKLY">("DATE");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [weekday, setWeekday] = useState("0");
  const [reason, setReason] = useState("");

  // Load the vendor's services to choose from.
  useEffect(() => {
    (async () => {
      try {
        const profile = await vendorApi.getProfile();
        const res = await serviceApi.list({
          vendorId: profile.data.data.id,
          limit: 100,
        });
        const list: ServiceSummary[] = res.data.data.services ?? [];
        setServices(list);
        if (list.length) setServiceId(list[0].id);
      } catch {
        toast.error("Failed to load services");
      } finally {
        setLoadingServices(false);
      }
    })();
  }, []);

  const loadBlocks = async (sid: string) => {
    setLoadingBlocks(true);
    try {
      const res = await availabilityApi.listBlocks({ serviceId: sid, limit: 200 });
      setBlocks(res.data.data ?? []);
    } catch {
      toast.error("Failed to load availability blocks");
    } finally {
      setLoadingBlocks(false);
    }
  };

  useEffect(() => {
    if (serviceId) loadBlocks(serviceId);
  }, [serviceId]);

  // Map blocked dates -> the block that covers them (for calendar decoration).
  const blockedDates = useMemo(() => {
    const map = new Map<string, AvailabilityBlock>();
    for (const b of blocks) {
      if ((b as any).kind === "RECURRING_WEEKLY") continue;
      for (const iso of expandRange(b.startDate, b.endDate)) {
        map.set(iso, b);
      }
    }
    return map;
  }, [blocks]);

  const recurringWeekdays = useMemo(() => {
    const set = new Set<number>();
    for (const b of blocks) {
      const wd = (b as any).weekday;
      if ((b as any).kind === "RECURRING_WEEKLY" && typeof wd === "number") {
        set.add(wd);
      }
    }
    return set;
  }, [blocks]);

  const resetForm = () => {
    setKind("DATE");
    setStartDate("");
    setEndDate("");
    setWeekday("0");
    setReason("");
  };

  const submit = async () => {
    if (!serviceId) {
      toast.error("Select a service first");
      return;
    }
    const payload: Record<string, unknown> = {
      serviceId,
      kind,
      reason: reason || undefined,
    };
    if (kind === "DATE") {
      if (!startDate) {
        toast.error("Start date is required");
        return;
      }
      payload.startDate = startDate;
      if (endDate) payload.endDate = endDate;
    } else {
      // RECURRING_WEEKLY still requires a startDate as the window start.
      payload.startDate = startDate || toInputDate(new Date());
      payload.weekday = Number(weekday);
    }

    setBusy(true);
    try {
      await availabilityApi.createBlock(payload);
      toast.success("Availability blocked");
      setOpen(false);
      resetForm();
      loadBlocks(serviceId);
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to block availability");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await availabilityApi.deleteBlock(id);
      toast.success("Block removed");
      loadBlocks(serviceId);
    } catch {
      toast.error("Failed to remove block");
    }
  };

  if (loadingServices) return <Spinner />;

  if (services.length === 0) {
    return (
      <EmptyState
        title="No services to manage"
        description="Create a service first to manage its availability calendar."
        icon="📅"
      />
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">Service</span>
          <select
            className="input-field max-w-xs"
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
          >
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <button className="btn-primary" onClick={() => setOpen(true)}>
          + Block Dates
        </button>
      </div>

      {recurringWeekdays.size > 0 && (
        <div className="mb-3 text-sm text-gray-600">
          Recurring weekly closures:{" "}
          <span className="font-medium">
            {[...recurringWeekdays].sort().map((w) => WEEKDAYS[w]).join(", ")}
          </span>
        </div>
      )}

      {loadingBlocks ? (
        <Spinner />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 card">
            <MonthCalendar
              renderDay={(day) => {
                const blocked = blockedDates.has(day.iso);
                const recurring = recurringWeekdays.has(day.date.getDay());
                if (!blocked && !recurring) return null;
                return (
                  <div
                    className={`text-[10px] truncate rounded px-1 ${
                      blocked
                        ? "bg-red-100 text-red-700"
                        : "bg-amber-100 text-amber-700"
                    }`}
                    title={blocked ? "Blocked" : "Weekly closed"}
                  >
                    {blocked ? "Blocked" : "Closed"}
                  </div>
                );
              }}
            />
            <div className="flex items-center gap-4 mt-4 text-xs text-gray-500">
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-red-100 inline-block" /> Blocked
              </span>
              <span className="flex items-center gap-1">
                <span className="w-3 h-3 rounded bg-amber-100 inline-block" /> Weekly closed
              </span>
            </div>
          </div>

          <div className="card">
            <h3 className="font-semibold text-gray-900 mb-3">Active Blocks</h3>
            {blocks.length === 0 ? (
              <EmptyState title="No blocks" icon="✅" />
            ) : (
              <div className="space-y-2">
                {blocks.map((b) => {
                  const recurring = (b as any).kind === "RECURRING_WEEKLY";
                  const wd = (b as any).weekday;
                  return (
                    <div
                      key={b.id}
                      className="flex items-center justify-between border border-gray-100 rounded-lg p-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-gray-800">
                          {recurring
                            ? `Every ${WEEKDAYS[wd] ?? "—"}`
                            : b.endDate && b.endDate !== b.startDate
                            ? `${formatDate(b.startDate)} → ${formatDate(b.endDate)}`
                            : formatDate(b.startDate)}
                        </p>
                        {b.reason && (
                          <p className="text-xs text-gray-500">{b.reason}</p>
                        )}
                      </div>
                      <button
                        className="text-red-600 text-sm"
                        onClick={() => remove(b.id)}
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <Modal
        open={open}
        title="Block Availability"
        onClose={() => setOpen(false)}
      >
        <div className="space-y-4">
          <Field label="Block Type">
            <select
              className="input-field"
              value={kind}
              onChange={(e) =>
                setKind(e.target.value as "DATE" | "RECURRING_WEEKLY")
              }
            >
              <option value="DATE">Specific date / range</option>
              <option value="RECURRING_WEEKLY">Recurring weekday</option>
            </select>
          </Field>

          {kind === "DATE" ? (
            <div className="grid grid-cols-2 gap-4">
              <Field label="Start Date" required>
                <input
                  type="date"
                  className="input-field"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </Field>
              <Field label="End Date" hint="Optional (defaults to start)">
                <input
                  type="date"
                  className="input-field"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </Field>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <Field label="Weekday">
                <select
                  className="input-field"
                  value={weekday}
                  onChange={(e) => setWeekday(e.target.value)}
                >
                  {WEEKDAYS.map((w, i) => (
                    <option key={w} value={i}>
                      {w}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Effective From" hint="Defaults to today">
                <input
                  type="date"
                  className="input-field"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </Field>
            </div>
          )}

          <Field label="Reason" hint="Optional">
            <input
              className="input-field"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Maintenance, Holiday"
            />
          </Field>

          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={submit} disabled={busy}>
              {busy ? "Saving..." : "Block"}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
