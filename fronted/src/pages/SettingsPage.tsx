import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bell,
  Mail,
  MessageSquare,
  Smartphone,
  Globe,
  LogOut,
  ShieldAlert,
  FileText,
  Lock,
} from "lucide-react";
import toast from "react-hot-toast";
import { usersApi, type UserPreferences, type NotificationChannelToggles } from "../services/api";
import { useAppDispatch } from "../store/hooks";
import { logout } from "../store/slices/authSlice";
import { apiErrorMessage } from "../utils/format";

const CHANNELS: { key: keyof NotificationChannelToggles; label: string; icon: typeof Bell }[] = [
  { key: "PUSH", label: "Push notifications", icon: Smartphone },
  { key: "EMAIL", label: "Email", icon: Mail },
  { key: "SMS", label: "SMS", icon: MessageSquare },
  { key: "WHATSAPP", label: "WhatsApp", icon: MessageSquare },
];

function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-11 h-6 rounded-full relative transition-colors ${on ? "bg-primary-600" : "bg-gray-300"}`}
      aria-pressed={on}
    >
      <span
        className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
          on ? "translate-x-5" : ""
        }`}
      />
    </button>
  );
}

export default function SettingsPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const [prefs, setPrefs] = useState<UserPreferences | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    usersApi.getPreferences().then(setPrefs).catch(() => undefined);
  }, []);

  const persist = async (next: UserPreferences) => {
    setPrefs(next);
    setSaving(true);
    try {
      await usersApi.updatePreferences(next);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save settings"));
    } finally {
      setSaving(false);
    }
  };

  const toggleChannel = (key: keyof NotificationChannelToggles) => {
    if (!prefs) return;
    persist({
      ...prefs,
      notifications: {
        ...prefs.notifications,
        channels: { ...prefs.notifications.channels, [key]: !prefs.notifications.channels[key] },
      },
    });
  };

  const setLanguage = (language: string) => {
    if (!prefs) return;
    persist({ ...prefs, language });
  };

  const handleLogout = async () => {
    await dispatch(logout());
    toast.success("Signed out");
    navigate("/");
  };

  const handleDeactivate = async () => {
    if (!window.confirm("Deactivate your account? You can reactivate by logging in again.")) return;
    try {
      await usersApi.deactivate();
      await dispatch(logout());
      toast.success("Account deactivated");
      navigate("/");
    } catch (e) {
      toast.error(apiErrorMessage(e));
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Settings</h1>

      {/* Notifications */}
      <div className="card space-y-3">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2">
          <Bell size={18} /> Notifications
          {saving && <span className="text-xs text-gray-400 font-normal">saving…</span>}
        </h2>
        {!prefs ? (
          <p className="text-sm text-gray-400">Loading…</p>
        ) : (
          CHANNELS.map((c) => (
            <div key={c.key} className="flex items-center justify-between py-1">
              <span className="flex items-center gap-2 text-sm text-gray-700">
                <c.icon size={16} className="text-gray-400" /> {c.label}
              </span>
              <Toggle on={!!prefs.notifications.channels[c.key]} onClick={() => toggleChannel(c.key)} />
            </div>
          ))
        )}
      </div>

      {/* Language */}
      <div className="card space-y-3">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2">
          <Globe size={18} /> Language
        </h2>
        <div className="flex gap-2">
          {[
            { v: "en", label: "English" },
            { v: "hi", label: "हिन्दी" },
          ].map((l) => (
            <button
              key={l.v}
              onClick={() => setLanguage(l.v)}
              className={`px-4 py-2 rounded-lg text-sm border ${
                prefs?.language === l.v
                  ? "bg-primary-600 text-white border-primary-600"
                  : "bg-white text-gray-600 border-gray-200"
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      {/* Account & legal */}
      <div className="card divide-y divide-gray-100">
        <Link to="/profile" className="flex items-center gap-3 py-3 text-sm text-gray-700 hover:text-primary-600">
          <Lock size={16} className="text-gray-400" /> Profile & Password
        </Link>
        <a href="#" className="flex items-center gap-3 py-3 text-sm text-gray-700 hover:text-primary-600">
          <FileText size={16} className="text-gray-400" /> Privacy Policy
        </a>
        <a href="#" className="flex items-center gap-3 py-3 text-sm text-gray-700 hover:text-primary-600">
          <FileText size={16} className="text-gray-400" /> Terms of Service
        </a>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 py-3 text-sm text-gray-700 hover:text-primary-600"
        >
          <LogOut size={16} className="text-gray-400" /> Sign Out
        </button>
      </div>

      {/* Danger zone */}
      <div className="card border-red-200">
        <h2 className="font-semibold text-red-600 flex items-center gap-2 mb-2">
          <ShieldAlert size={18} /> Danger Zone
        </h2>
        <p className="text-xs text-gray-500 mb-3">
          Deactivating signs you out and hides your account. Log in again to reactivate.
        </p>
        <button
          onClick={handleDeactivate}
          className="border border-red-300 text-red-600 px-4 py-2 rounded-lg hover:bg-red-50 transition-colors text-sm font-medium"
        >
          Deactivate Account
        </button>
      </div>
    </div>
  );
}
