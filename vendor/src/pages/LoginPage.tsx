import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import toast from "react-hot-toast";
import { authApi } from "../services/api";
import { useAuth } from "../hooks/useAuth";
import type { AuthUser } from "../types";

export default function LoginPage() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier || !password) {
      toast.error("Please enter your credentials");
      return;
    }
    // The identifier can be an email or a phone number — route it to the
    // correct login field the backend expects.
    const isEmail = identifier.includes("@");
    setLoading(true);
    try {
      const res = await authApi.login({
        ...(isEmail ? { email: identifier } : { phone: identifier }),
        password,
      });
      const { accessToken, refreshToken, user } = res.data.data as {
        accessToken: string;
        refreshToken?: string;
        user: AuthUser;
      };
      if (user.role !== "VENDOR") {
        toast.error("This account is not registered as a vendor");
        setLoading(false);
        return;
      }
      login(accessToken, user, refreshToken ?? null);
      toast.success("Welcome back");
      navigate("/");
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-500 to-green-800 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">ApnaDemand</h1>
          <p className="text-gray-500 mt-2">Vendor Panel Login</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Email or Phone
            </label>
            <input
              type="text"
              className="input-field"
              placeholder="Enter email or phone number"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Password
            </label>
            <input
              type="password"
              className="input-field"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            className="btn-primary w-full py-3"
            disabled={loading}
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
        <p className="text-center text-sm text-gray-500 mt-6">
          New vendor?{" "}
          <Link to="/register" className="text-primary-600 font-medium">
            Register your business
          </Link>
        </p>
      </div>
    </div>
  );
}
