import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle, Loader2, MailCheck } from "lucide-react";
import { authApi } from "../services/api";
import { apiErrorMessage } from "../utils/format";

type Phase = "idle" | "verifying" | "success" | "error";

/** Email verification via emailed token (50.2). */
export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const tokenFromUrl = params.get("token") || "";
  const [token, setToken] = useState(tokenFromUrl);
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState<string | null>(null);
  const attempted = useRef(false);

  const verify = async (t: string) => {
    if (!t.trim()) return;
    setPhase("verifying");
    setMessage(null);
    try {
      await authApi.verifyEmail(t.trim());
      setPhase("success");
    } catch (err) {
      setMessage(apiErrorMessage(err, "Verification failed or link expired"));
      setPhase("error");
    }
  };

  // Auto-verify when arriving with a token in the URL.
  useEffect(() => {
    if (tokenFromUrl && !attempted.current) {
      attempted.current = true;
      verify(tokenFromUrl);
    }
  }, [tokenFromUrl]);

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="card text-center">
        {phase === "success" ? (
          <>
            <CheckCircle2 size={56} className="text-green-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-900">Email Verified</h1>
            <p className="text-gray-500 mt-1">Your email address has been confirmed.</p>
            <Link to="/login" className="btn-primary inline-block mt-6">
              Continue to Sign In
            </Link>
          </>
        ) : phase === "error" ? (
          <>
            <XCircle size={56} className="text-red-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-900">Verification Failed</h1>
            <p className="text-gray-500 mt-1">{message}</p>
            <button onClick={() => setPhase("idle")} className="btn-secondary inline-block mt-6">
              Try Again
            </button>
          </>
        ) : phase === "verifying" ? (
          <>
            <Loader2 size={48} className="text-primary-500 mx-auto mb-4 animate-spin" />
            <h1 className="text-xl font-semibold text-gray-900">Verifying your email...</h1>
          </>
        ) : (
          <>
            <MailCheck size={48} className="text-primary-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-900 mb-1">Verify Your Email</h1>
            <p className="text-gray-500 mb-6 text-sm">
              Paste the verification token from your email to confirm your address.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                verify(token);
              }}
              className="space-y-4 text-left"
            >
              <div>
                <label className="label">Verification Token</label>
                <input
                  className="input-field"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  required
                />
              </div>
              <button type="submit" className="btn-primary w-full py-3" disabled={!token.trim()}>
                Verify Email
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
