import { useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { authApi } from "../services/api";
import { apiErrorMessage } from "../utils/format";

/** Request a password reset link (Task 50.2). */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await authApi.forgotPassword(email.trim());
      setSent(true);
      toast.success("If that email exists, a reset link is on its way");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not send reset link"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="card">
        <h1 className="text-2xl font-bold text-gray-900 text-center mb-1">Reset Password</h1>
        <p className="text-center text-sm text-gray-500 mb-6">
          Enter your email and we'll send you a reset link
        </p>

        {sent ? (
          <div className="text-center space-y-4">
            <p className="text-sm text-gray-600">
              Check your inbox for a reset link. The link expires shortly for security.
            </p>
            <Link to="/reset-password" className="btn-outline inline-block">
              I have a reset token
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label">Email</label>
              <input
                type="email"
                className="input-field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
              {loading ? "Sending..." : "Send Reset Link"}
            </button>
          </form>
        )}

        <p className="text-center text-sm text-gray-500 mt-5">
          <Link to="/login" className="text-primary-600 hover:text-primary-800">
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
