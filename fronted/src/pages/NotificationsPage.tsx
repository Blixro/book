import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  CheckCheck,
  CalendarClock,
  CreditCard,
  Tag,
  Star,
  Info,
} from "lucide-react";
import { notificationsApi } from "../services/api";
import type { NotificationItem } from "../types";
import { apiErrorMessage } from "../utils/format";
import toast from "react-hot-toast";

const ICONS: Record<string, typeof Bell> = {
  BOOKING: CalendarClock,
  PAYMENT: CreditCard,
  REMINDER: CalendarClock,
  OFFER: Tag,
  REVIEW: Star,
};

function iconFor(type?: string) {
  if (!type) return Info;
  const key = Object.keys(ICONS).find((k) => type.toUpperCase().includes(k));
  return key ? ICONS[key] : Info;
}

function groupByDate(items: NotificationItem[]): Record<string, NotificationItem[]> {
  const groups: Record<string, NotificationItem[]> = {};
  const today = new Date().toDateString();
  const yest = new Date(Date.now() - 86400000).toDateString();
  for (const n of items) {
    const d = new Date(n.createdAt).toDateString();
    const label = d === today ? "Today" : d === yest ? "Yesterday" : d;
    (groups[label] = groups[label] || []).push(n);
  }
  return groups;
}

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    notificationsApi
      .list({ limit: 50 })
      .then((d) => setItems(d.notifications ?? []))
      .catch((e) => toast.error(apiErrorMessage(e, "Could not load notifications")))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const markAll = async () => {
    try {
      await notificationsApi.markAllRead();
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      toast.success("All marked read");
    } catch (e) {
      toast.error(apiErrorMessage(e));
    }
  };

  const open = async (n: NotificationItem) => {
    if (!n.read) {
      try {
        await notificationsApi.markRead(n.id);
        setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
      } catch {
        /* ignore */
      }
    }
    // Route to the most relevant screen based on notification type.
    const t = (n.type || "").toUpperCase();
    if (t.includes("PAYMENT") || t.includes("BOOKING") || t.includes("REMINDER")) navigate("/my-bookings");
    else if (t.includes("OFFER")) navigate("/coupons");
    else if (t.includes("REVIEW")) navigate("/my-bookings");
    else if (t.includes("QUOTE")) navigate("/quotes");
    else if (t.includes("VISIT")) navigate("/site-visits");
  };

  const groups = groupByDate(items);
  const unread = items.filter((n) => !n.read).length;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Bell size={22} /> Notifications
          </h1>
          <p className="text-sm text-gray-500">
            {unread > 0 ? `${unread} unread` : "You're all caught up"}
          </p>
        </div>
        {items.length > 0 && (
          <button onClick={markAll} className="btn-secondary py-2 inline-flex items-center gap-1.5 text-sm">
            <CheckCheck size={16} /> Mark all read
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-16 bg-gray-100 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <Bell size={40} className="mx-auto mb-3 opacity-40" />
          No notifications yet
        </div>
      ) : (
        <div className="space-y-6">
          {Object.entries(groups).map(([label, list]) => (
            <div key={label}>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                {label}
              </p>
              <div className="space-y-2">
                {list.map((n) => {
                  const Icon = iconFor(n.type);
                  return (
                    <button
                      key={n.id}
                      onClick={() => open(n)}
                      className={`w-full text-left flex gap-3 p-3 rounded-xl border transition-colors ${
                        n.read
                          ? "bg-white border-gray-200"
                          : "bg-primary-50/60 border-primary-200"
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                          n.read ? "bg-gray-100 text-gray-500" : "bg-primary-100 text-primary-600"
                        }`}
                      >
                        <Icon size={17} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-gray-900">{n.title}</p>
                        <p className="text-xs text-gray-500 line-clamp-2">{n.message}</p>
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {new Date(n.createdAt).toLocaleString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                            day: "numeric",
                            month: "short",
                          })}
                        </p>
                      </div>
                      {!n.read && <span className="w-2 h-2 rounded-full bg-primary-600 mt-1.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <button onClick={() => navigate("/dashboard")} className="text-sm text-primary-600 mt-8">
        ← Back to dashboard
      </button>
    </div>
  );
}
