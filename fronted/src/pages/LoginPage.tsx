import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Mail, Phone, Lock, User as UserIcon } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { clearAuthError, login, register } from "../store/slices/authSlice";

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { status, error, isAuthenticated } = useAppSelector((s) => s.auth);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifierType, setIdentifierType] = useState<"phone" | "email">("phone");
  const [form, setForm] = useState({ name: "", email: "", phone: "", password: "" });

  const redirectTo = (location.state as { from?: string } | null)?.from || "/dashboard";

  useEffect(() => {
    if (isAuthenticated) navigate(redirectTo, { replace: true });
  }, [isAuthenticated, navigate, redirectTo]);

  useEffect(() => {
    dispatch(clearAuthError());
  }, [mode, dispatch]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "login") {
      const payload =
        identifierType === "phone"
          ? { phone: form.phone, password: form.password }
          : { email: form.email, password: form.password };
      const res = await dispatch(login(payload));
      if (login.fulfilled.match(res)) {
        toast.success("Welcome back!");
        navigate(redirectTo, { replace: true });
      }
    } else {
      const res = await dispatch(
        register({ name: form.name, email: form.email, phone: form.phone, password: form.password })
      );
      if (register.fulfilled.match(res)) {
        toast.success("Account created!");
        navigate(redirectTo, { replace: true });
      }
    }
  };

  const loading = status === "loading";

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="card">
        <h1 className="text-2xl font-bold text-gray-900 text-center mb-1">
          {mode === "login" ? "Sign In" : "Create Account"}
        </h1>
        <p className="text-center text-sm text-gray-500 mb-6">
          {mode === "login" ? "Access your bookings and quotes" : "Join ApnaDemand to book events"}
        </p>

        {error && (
          <div className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <Field icon={<UserIcon size={16} />} label="Full Name">
              <input className="input-field pl-9" value={form.name} onChange={set("name")} required />
            </Field>
          )}

          {mode === "login" && (
            <div className="flex gap-2 text-sm">
              <button
                type="button"
                onClick={() => setIdentifierType("phone")}
                className={identifierType === "phone" ? "btn-primary py-1.5 flex-1" : "btn-secondary py-1.5 flex-1"}
              >
                Phone
              </button>
              <button
                type="button"
                onClick={() => setIdentifierType("email")}
                className={identifierType === "email" ? "btn-primary py-1.5 flex-1" : "btn-secondary py-1.5 flex-1"}
              >
                Email
              </button>
            </div>
          )}

          {(mode === "register" || identifierType === "phone") && (
            <Field icon={<Phone size={16} />} label="Phone Number">
              <input
                type="tel"
                className="input-field pl-9"
                value={form.phone}
                onChange={set("phone")}
                required={mode === "register" || identifierType === "phone"}
                placeholder="9876543210"
              />
            </Field>
          )}

          {(mode === "register" || identifierType === "email") && (
            <Field icon={<Mail size={16} />} label="Email">
              <input
                type="email"
                className="input-field pl-9"
                value={form.email}
                onChange={set("email")}
                required={mode === "register" || identifierType === "email"}
              />
            </Field>
          )}

          <Field icon={<Lock size={16} />} label="Password">
            <input
              type="password"
              className="input-field pl-9"
              value={form.password}
              onChange={set("password")}
              required
              minLength={8}
            />
          </Field>

          {mode === "login" && (
            <div className="flex justify-between text-sm">
              <Link to="/verify-otp" className="text-primary-600 hover:text-primary-800">
                Login with OTP
              </Link>
              <Link to="/forgot-password" className="text-primary-600 hover:text-primary-800">
                Forgot password?
              </Link>
            </div>
          )}

          <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
            {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
          </button>
        </form>

        <p className="text-center text-sm text-gray-500 mt-5">
          {mode === "login" ? "Don't have an account?" : "Already have an account?"}
          <button
            onClick={() => setMode(mode === "login" ? "register" : "login")}
            className="text-primary-600 hover:text-primary-800 ml-1 font-medium"
          >
            {mode === "login" ? "Sign Up" : "Sign In"}
          </button>
        </p>
      </div>
    </div>
  );
}

function Field({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">{icon}</span>
        {children}
      </div>
    </div>
  );
}
