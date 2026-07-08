import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { userApi } from "../../services/api";
import { Spinner } from "../ui";

// 60 — Notification preferences. Edits the per-channel master toggles and the
// per-type overrides stored on the user's preferences blob
// (GET/PUT /users/preferences). Mirrors the backend channelTogglesSchema.

const CHANNELS: { key: ChannelKey; label: string; hint: string }[] = [
  { key: "IN_APP", label: "In-app", hint: "Alerts inside the panel" },
  { key: "EMAIL", label: "Email", hint: "Sent to your email" },
  { key: "SMS", label: "SMS", hint: "Text messages" },
  { key: "PUSH", label: "Push", hint: "Mobile push notifications" },
  { key: "WHATSAPP", label: "WhatsApp", hint: "WhatsApp messages" },
];

// Vendor-relevant notification types surfaced for per-type control.
const TYPES: { key: string; label: string }[] = [
  { key: "BOOKING_CREATED", label: "New bookings" },
  { key: "BOOKING_STATUS_CHANGED", label: "Booking status changes" },
  { key: "QUOTE_REQUESTED", label: "New quote requests" },
  { key: "QUOTE_NEGOTIATION", label: "Quote negotiations" },
  { key: "PAYMENT_RECEIVED", label: "Payments received" },
  { key: "SETTLEMENT_UPDATE", label: "Settlement updates" },
  { key: "PROMOTIONS", label: "Promotions & tips" },
];

type ChannelKey = "IN_APP" | "EMAIL" | "SMS" | "PUSH" | "WHATSAPP";
type ChannelToggles = Partial<Record<ChannelKey, boolean>>;

interface Preferences {
  language?: string;
  currency?: string;
  notifications?: {
    channels?: ChannelToggles;
    types?: Record<string, ChannelToggles>;
  };
}

export default function NotificationsTab() {
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await userApi.getPreferences();
      setPrefs(res.data.data ?? {});
    } catch {
      toast.error("Failed to load preferences");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const channelEnabled = (c: ChannelKey) =>
    prefs?.notifications?.channels?.[c] !== false;

  const toggleChannel = (c: ChannelKey) =>
    setPrefs((p) => {
      const channels = { ...(p?.notifications?.channels ?? {}) };
      channels[c] = !(channels[c] !== false);
      return {
        ...p,
        notifications: { ...p?.notifications, channels },
      };
    });

  // A type is "on" for a channel unless explicitly disabled.
  const typeEnabled = (type: string, c: ChannelKey) =>
    prefs?.notifications?.types?.[type]?.[c] !== false;

  const toggleType = (type: string, c: ChannelKey) =>
    setPrefs((p) => {
      const types = { ...(p?.notifications?.types ?? {}) };
      const row = { ...(types[type] ?? {}) };
      row[c] = !(row[c] !== false);
      types[type] = row;
      return {
        ...p,
        notifications: { ...p?.notifications, types },
      };
    });

  const save = async () => {
    setSaving(true);
    try {
      await userApi.updatePreferences({
        notifications: {
          channels: prefs?.notifications?.channels ?? {},
          types: prefs?.notifications?.types ?? {},
        },
      });
      toast.success("Preferences saved");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to save preferences");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-semibold text-gray-900 mb-1">Channels</h3>
        <p className="text-sm text-gray-500 mb-3">
          Master switches for how you receive notifications.
        </p>
        <div className="space-y-2">
          {CHANNELS.map((c) => (
            <label
              key={c.key}
              className="flex items-center justify-between border border-gray-200 rounded-lg p-3 cursor-pointer"
            >
              <div>
                <p className="font-medium text-gray-800">{c.label}</p>
                <p className="text-xs text-gray-400">{c.hint}</p>
              </div>
              <input
                type="checkbox"
                className="w-5 h-5 accent-primary-500"
                checked={channelEnabled(c.key)}
                onChange={() => toggleChannel(c.key)}
              />
            </label>
          ))}
        </div>
      </div>

      <div>
        <h3 className="font-semibold text-gray-900 mb-1">By Notification Type</h3>
        <p className="text-sm text-gray-500 mb-3">
          Fine-tune which events reach you on each channel.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="table-header">Event</th>
                {CHANNELS.map((c) => (
                  <th key={c.key} className="table-header text-center">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TYPES.map((t) => (
                <tr key={t.key} className="border-b border-gray-100">
                  <td className="table-cell font-medium">{t.label}</td>
                  {CHANNELS.map((c) => {
                    const channelOff = !channelEnabled(c.key);
                    return (
                      <td key={c.key} className="table-cell text-center">
                        <input
                          type="checkbox"
                          className="w-4 h-4 accent-primary-500 disabled:opacity-40"
                          checked={!channelOff && typeEnabled(t.key, c.key)}
                          disabled={channelOff}
                          onChange={() => toggleType(t.key, c.key)}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-400 mt-2">
          Disabled channels above turn off all of their per-type toggles.
        </p>
      </div>

      <button className="btn-primary" onClick={save} disabled={saving}>
        {saving ? "Saving..." : "Save preferences"}
      </button>
    </div>
  );
}
