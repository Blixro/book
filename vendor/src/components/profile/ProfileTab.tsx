import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { vendorApi } from "../../services/api";
import { SERVICE_TYPE_LABELS } from "../../types";
import type { VendorProfile, VendorType } from "../../types";
import { Spinner, Field, StatusBadge } from "../ui";

// 60 — Vendor profile management. Edits business identity, address, service
// areas and bank details, and surfaces the multi-service upgrade request.

export default function ProfileTab() {
  const [profile, setProfile] = useState<VendorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [businessName, setBusinessName] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [pincode, setPincode] = useState("");
  const [serviceCities, setServiceCities] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [bankName, setBankName] = useState("");

  const load = async () => {
    try {
      const res = await vendorApi.getProfile();
      const p: VendorProfile = res.data.data;
      setProfile(p);
      setBusinessName(p.businessName ?? "");
      setLine1(p.businessAddress?.line1 ?? "");
      setLine2(p.businessAddress?.line2 ?? "");
      setCity(p.businessAddress?.city ?? "");
      setStateName(p.businessAddress?.state ?? "");
      setPincode(p.businessAddress?.pincode ?? "");
      const areas = Array.isArray(p.serviceAreas) ? p.serviceAreas : [];
      const cities = areas.flatMap((a: any) => a.cities ?? []);
      setServiceCities(cities.join(", "));
      setAccountHolder(p.bankDetails?.accountHolder ?? "");
      setAccountNumber(p.bankDetails?.accountNumber ?? "");
      setIfsc(p.bankDetails?.ifsc ?? "");
      setBankName(p.bankDetails?.bankName ?? "");
    } catch {
      toast.error("Failed to load profile");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await vendorApi.updateProfileJson({
        businessName,
        businessAddress: {
          line1,
          line2: line2 || undefined,
          city,
          state: stateName,
          pincode,
          country: "India",
        },
        serviceAreas: [
          {
            type: "CITY",
            cities: serviceCities
              .split(",")
              .map((c) => c.trim())
              .filter(Boolean),
          },
        ],
        bankDetails: {
          accountHolder,
          accountNumber,
          ifsc: ifsc.toUpperCase(),
          bankName,
        },
      });
      toast.success("Profile updated");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const requestMultiService = async () => {
    try {
      await vendorApi.requestMultiService("Requesting additional service types");
      toast.success("Multi-service request submitted");
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Request failed");
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge status={profile?.status} />
        {(profile?.businessTypes ?? []).map((t) => (
          <span key={t} className="badge badge-info">
            {SERVICE_TYPE_LABELS[t as VendorType] || t}
          </span>
        ))}
        {profile?.status === "APPROVED" &&
          !profile?.multiServiceEnabled &&
          !profile?.multiServiceRequested && (
            <button
              className="btn-secondary text-sm ml-auto"
              onClick={requestMultiService}
            >
              Request multi-service
            </button>
          )}
        {profile?.multiServiceRequested && !profile?.multiServiceEnabled && (
          <span className="text-sm text-gray-500 ml-auto">
            Multi-service request pending review
          </span>
        )}
      </div>

      <div>
        <h3 className="font-semibold text-gray-900 mb-3">Business Details</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Business Name" className="sm:col-span-2">
            <input
              className="input-field"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
            />
          </Field>
          <Field label="Address Line 1" className="sm:col-span-2">
            <input
              className="input-field"
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
            />
          </Field>
          <Field label="Address Line 2" className="sm:col-span-2">
            <input
              className="input-field"
              value={line2}
              onChange={(e) => setLine2(e.target.value)}
            />
          </Field>
          <Field label="City">
            <input
              className="input-field"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </Field>
          <Field label="State">
            <input
              className="input-field"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
            />
          </Field>
          <Field label="Pincode">
            <input
              className="input-field"
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
            />
          </Field>
          <Field label="Service Cities" hint="Comma separated">
            <input
              className="input-field"
              value={serviceCities}
              onChange={(e) => setServiceCities(e.target.value)}
            />
          </Field>
        </div>
      </div>

      <div>
        <h3 className="font-semibold text-gray-900 mb-3">
          Bank Details (settlements)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Account Holder">
            <input
              className="input-field"
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
            />
          </Field>
          <Field label="Account Number">
            <input
              className="input-field"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
            />
          </Field>
          <Field label="IFSC">
            <input
              className="input-field uppercase"
              value={ifsc}
              onChange={(e) => setIfsc(e.target.value)}
            />
          </Field>
          <Field label="Bank Name">
            <input
              className="input-field"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
            />
          </Field>
        </div>
      </div>

      <button className="btn-primary" onClick={save} disabled={saving}>
        {saving ? "Saving..." : "Save changes"}
      </button>
    </div>
  );
}
