import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { authApi, vendorApi } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import { SERVICE_TYPE_LIST, docRequirementFor } from "../lib/serviceTypes";
import type { AuthUser, VendorType } from "../types";
import { Field } from "../components/ui";

// 55.2 — Vendor registration with business details + document upload.
// The flow creates the user account (role VENDOR), signs them in, then submits
// the vendor business profile + KYC documents which lands in PENDING status.

interface FormState {
  // account
  name: string;
  email: string;
  phone: string;
  password: string;
  // business
  businessName: string;
  businessType: VendorType | "";
  panNumber: string;
  gstNumber: string;
  registrationNumber: string;
  // address
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  serviceCities: string;
  // bank
  accountHolder: string;
  accountNumber: string;
  ifsc: string;
  bankName: string;
}

const initial: FormState = {
  name: "",
  email: "",
  phone: "",
  password: "",
  businessName: "",
  businessType: "",
  panNumber: "",
  gstNumber: "",
  registrationNumber: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  pincode: "",
  serviceCities: "",
  accountHolder: "",
  accountNumber: "",
  ifsc: "",
  bankName: "",
};

const STEPS = ["Account", "Business", "Location & Bank", "Documents"];

export default function RegisterPage() {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<FormState>(initial);
  const [docs, setDocs] = useState<{
    gstCertificate?: File;
    panCard?: File;
    businessLicense?: File;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  const set = (k: keyof FormState, v: string) =>
    setForm((f) => ({ ...f, [k]: v }));

  // Document/GST requirements depend on the selected business type.
  const docReq = docRequirementFor(form.businessType);

  const validateStep = (): boolean => {
    if (step === 0) {
      if (!form.name || !form.email || !form.phone || form.password.length < 8) {
        toast.error("Fill all account fields (password min 8 chars)");
        return false;
      }
    }
    if (step === 1) {
      if (!form.businessName || !form.businessType || !form.panNumber) {
        toast.error("Business name, type and PAN are required");
        return false;
      }
      if (docReq.gstRequired && !form.gstNumber.trim()) {
        toast.error("GST number is mandatory for this business type");
        return false;
      }
    }
    if (step === 2) {
      if (
        !form.line1 ||
        !form.city ||
        !form.state ||
        !/^[0-9]{6}$/.test(form.pincode) ||
        !form.serviceCities.trim() ||
        !form.accountHolder ||
        !form.accountNumber ||
        !form.ifsc ||
        !form.bankName
      ) {
        toast.error("Complete address, service areas and bank details");
        return false;
      }
    }
    return true;
  };

  const next = () => {
    if (validateStep()) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };
  const back = () => setStep((s) => Math.max(s - 1, 0));

  const handleSubmit = async () => {
    if (!docs.panCard) {
      toast.error("PAN card document is required");
      return;
    }
    const gstNeeded = docReq.gstRequired || !!form.gstNumber;
    if (gstNeeded && !docs.gstCertificate) {
      toast.error(
        docReq.gstRequired
          ? "GST certificate is mandatory for this business type"
          : "GST certificate is required when a GST number is provided"
      );
      return;
    }
    if (docReq.licenseRequired && !docs.businessLicense) {
      toast.error(`${docReq.licenseLabel} is required for this business type`);
      return;
    }
    setSubmitting(true);
    try {
      // 1) Create the user account and authenticate.
      const regRes = await authApi.register({
        name: form.name,
        email: form.email,
        phone: form.phone,
        password: form.password,
        role: "VENDOR",
      });
      const { accessToken, refreshToken, user } = regRes.data.data as {
        accessToken: string;
        refreshToken?: string;
        user: AuthUser;
      };
      login(accessToken, user, refreshToken ?? null);

      // 2) Submit the vendor business profile + documents (multipart).
      const fd = new FormData();
      fd.append("businessName", form.businessName);
      fd.append("businessType", form.businessType);
      fd.append("panNumber", form.panNumber.toUpperCase());
      if (form.gstNumber) fd.append("gstNumber", form.gstNumber.toUpperCase());
      if (form.registrationNumber)
        fd.append("registrationNumber", form.registrationNumber);
      fd.append(
        "businessAddress",
        JSON.stringify({
          line1: form.line1,
          line2: form.line2 || undefined,
          city: form.city,
          state: form.state,
          pincode: form.pincode,
          country: "India",
        })
      );
      fd.append(
        "serviceAreas",
        JSON.stringify([
          {
            type: "CITY",
            cities: form.serviceCities
              .split(",")
              .map((c) => c.trim())
              .filter(Boolean),
          },
        ])
      );
      fd.append(
        "bankDetails",
        JSON.stringify({
          accountHolder: form.accountHolder,
          accountNumber: form.accountNumber,
          ifsc: form.ifsc.toUpperCase(),
          bankName: form.bankName,
        })
      );
      if (docs.gstCertificate)
        fd.append("gstCertificate", docs.gstCertificate);
      if (docs.panCard) fd.append("panCard", docs.panCard);
      if (docs.businessLicense)
        fd.append("businessLicense", docs.businessLicense);

      await vendorApi.register(fd);
      toast.success("Registration submitted — pending admin approval");
      navigate("/");
    } catch (err: any) {
      toast.error(
        err.response?.data?.message || "Registration failed, please review"
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-500 to-green-800 p-4 py-10">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl mx-auto p-8">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">
            Register your business
          </h1>
          <p className="text-gray-500 mt-1">Join ApnaDemand as a vendor</p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center justify-between mb-8">
          {STEPS.map((label, i) => (
            <div key={label} className="flex-1 flex items-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
                  i <= step
                    ? "bg-primary-500 text-white"
                    : "bg-gray-200 text-gray-500"
                }`}
              >
                {i + 1}
              </div>
              <span
                className={`ml-2 text-xs hidden sm:inline ${
                  i <= step ? "text-gray-900 font-medium" : "text-gray-400"
                }`}
              >
                {label}
              </span>
              {i < STEPS.length - 1 && (
                <div className="flex-1 h-0.5 bg-gray-200 mx-2" />
              )}
            </div>
          ))}
        </div>

        {step === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Full Name" required>
              <input
                className="input-field"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
              />
            </Field>
            <Field label="Phone" required>
              <input
                className="input-field"
                value={form.phone}
                onChange={(e) => set("phone", e.target.value)}
              />
            </Field>
            <Field label="Email" required>
              <input
                type="email"
                className="input-field"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
              />
            </Field>
            <Field label="Password" required hint="Minimum 8 characters">
              <input
                type="password"
                className="input-field"
                value={form.password}
                onChange={(e) => set("password", e.target.value)}
              />
            </Field>
          </div>
        )}

        {step === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Business Name" required className="sm:col-span-2">
              <input
                className="input-field"
                value={form.businessName}
                onChange={(e) => set("businessName", e.target.value)}
              />
            </Field>
            <Field label="Service Type" required className="sm:col-span-2">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SERVICE_TYPE_LIST.map((s) => (
                  <button
                    key={s.type}
                    type="button"
                    onClick={() => set("businessType", s.type)}
                    className={`p-3 rounded-lg border text-sm text-left transition-colors ${
                      form.businessType === s.type
                        ? "border-primary-500 bg-primary-50"
                        : "border-gray-200 hover:border-primary-300"
                    }`}
                  >
                    <span className="text-lg mr-1">{s.icon}</span>
                    {s.label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="PAN Number" required hint="Format: ABCDE1234F">
              <input
                className="input-field uppercase"
                value={form.panNumber}
                onChange={(e) => set("panNumber", e.target.value)}
              />
            </Field>
            <Field
              label="GST Number"
              required={docReq.gstRequired}
              hint={
                docReq.gstRequired
                  ? "Mandatory for this business type (certificate needed)"
                  : "Optional (requires certificate if provided)"
              }
            >
              <input
                className="input-field uppercase"
                value={form.gstNumber}
                onChange={(e) => set("gstNumber", e.target.value)}
              />
            </Field>
            <Field label="Registration Number" className="sm:col-span-2">
              <input
                className="input-field"
                value={form.registrationNumber}
                onChange={(e) => set("registrationNumber", e.target.value)}
              />
            </Field>
            {form.businessType && (
              <div className="sm:col-span-2 text-xs text-gray-600 bg-primary-50 border border-primary-100 rounded-lg px-3 py-2">
                📄 {docReq.note}
              </div>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Address Line 1" required className="sm:col-span-2">
              <input
                className="input-field"
                value={form.line1}
                onChange={(e) => set("line1", e.target.value)}
              />
            </Field>
            <Field label="Address Line 2" className="sm:col-span-2">
              <input
                className="input-field"
                value={form.line2}
                onChange={(e) => set("line2", e.target.value)}
              />
            </Field>
            <Field label="City" required>
              <input
                className="input-field"
                value={form.city}
                onChange={(e) => set("city", e.target.value)}
              />
            </Field>
            <Field label="State" required>
              <input
                className="input-field"
                value={form.state}
                onChange={(e) => set("state", e.target.value)}
              />
            </Field>
            <Field label="Pincode" required hint="6 digits">
              <input
                className="input-field"
                value={form.pincode}
                onChange={(e) => set("pincode", e.target.value)}
              />
            </Field>
            <Field
              label="Service Cities"
              required
              hint="Comma separated, e.g. Jaipur, Ajmer"
            >
              <input
                className="input-field"
                value={form.serviceCities}
                onChange={(e) => set("serviceCities", e.target.value)}
              />
            </Field>
            <div className="sm:col-span-2 border-t border-gray-200 pt-4 mt-2">
              <p className="font-medium text-gray-800 mb-3">
                Bank details (for settlements)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Account Holder" required>
                  <input
                    className="input-field"
                    value={form.accountHolder}
                    onChange={(e) => set("accountHolder", e.target.value)}
                  />
                </Field>
                <Field label="Account Number" required>
                  <input
                    className="input-field"
                    value={form.accountNumber}
                    onChange={(e) => set("accountNumber", e.target.value)}
                  />
                </Field>
                <Field label="IFSC" required>
                  <input
                    className="input-field uppercase"
                    value={form.ifsc}
                    onChange={(e) => set("ifsc", e.target.value)}
                  />
                </Field>
                <Field label="Bank Name" required>
                  <input
                    className="input-field"
                    value={form.bankName}
                    onChange={(e) => set("bankName", e.target.value)}
                  />
                </Field>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div className="text-sm text-gray-600 bg-primary-50 border border-primary-100 rounded-lg px-3 py-2.5">
              📄 {docReq.note}
            </div>
            {(
              [
                { key: "panCard", label: "PAN Card", required: true },
                {
                  key: "gstCertificate",
                  label: "GST Certificate",
                  required: docReq.gstRequired || !!form.gstNumber,
                },
                {
                  key: "businessLicense",
                  label: docReq.licenseLabel,
                  required: docReq.licenseRequired,
                },
              ] as const
            ).map((d) => (
              <div
                key={d.key}
                className="flex items-center justify-between border border-gray-200 rounded-lg p-4"
              >
                <div>
                  <p className="font-medium text-gray-800">
                    {d.label}
                    {d.required ? (
                      <span className="text-red-500"> *</span>
                    ) : (
                      <span className="text-gray-400 text-xs font-normal"> (optional)</span>
                    )}
                  </p>
                  <p className="text-xs text-gray-400">
                    {docs[d.key]?.name || "PDF, JPG or PNG"}
                  </p>
                </div>
                <label className="btn-secondary cursor-pointer">
                  {docs[d.key] ? "Replace" : "Upload"}
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={(e) =>
                      setDocs((prev) => ({
                        ...prev,
                        [d.key]: e.target.files?.[0],
                      }))
                    }
                  />
                </label>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between mt-8">
          {step > 0 ? (
            <button className="btn-secondary" onClick={back}>
              Back
            </button>
          ) : (
            <span />
          )}
          {step < STEPS.length - 1 ? (
            <button className="btn-primary" onClick={next}>
              Continue
            </button>
          ) : (
            <button
              className="btn-primary"
              onClick={handleSubmit}
              disabled={submitting}
            >
              {submitting ? "Submitting..." : "Submit registration"}
            </button>
          )}
        </div>

        <p className="text-center text-sm text-gray-500 mt-6">
          Already registered?{" "}
          <Link to="/login" className="text-primary-600 font-medium">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
