import { useState, useEffect } from "react";
import { admin } from "../services/api";
import toast from "react-hot-toast";
import { Loading, Empty, PageHeader } from "../components/States";

export default function SettingsPage() {
  const [settings, setSettings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await admin.getSettings();
      setSettings(res.data.data || []);
    } catch {
      toast.error("Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  const updateSetting = async (key: string, value: string) => {
    setSaving(key);
    try {
      await admin.updateSetting(key, value);
      toast.success(`${key.replace(/_/g, " ")} updated`);
      loadSettings();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update setting");
    } finally {
      setSaving(null);
    }
  };

  if (loading) return <Loading label="Loading settings..." />;

  return (
    <div>
      <PageHeader title="Platform Settings" subtitle="Configure global platform behaviour" />

      {settings.length === 0 ? (
        <div className="card">
          <Empty message="No configurable settings available yet" icon="⚙️" />
        </div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="table-header">Setting</th>
                  <th className="table-header">Value</th>
                  <th className="table-header">Type</th>
                </tr>
              </thead>
              <tbody>
                {settings.map((s: any) => (
                  <tr key={s.id || s.key} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="table-cell font-medium capitalize">{(s.key || "").replace(/_/g, " ")}</td>
                    <td className="table-cell">
                      <input
                        className="input-field text-sm py-1.5"
                        defaultValue={s.value}
                        disabled={saving === s.key}
                        onBlur={(e) => {
                          if (e.target.value !== String(s.value)) updateSetting(s.key, e.target.value);
                        }}
                      />
                    </td>
                    <td className="table-cell">
                      <span className="badge badge-info">{s.type || "string"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
