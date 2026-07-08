import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { authApi } from "../services/api";
import { useAppDispatch } from "../store/hooks";
import { verifyOtp } from "../store/slices/authSlice";
import { apiErrorMessage } from "../utils/format";

/** Phone OTP login / verification flow (Task 50.2). */
export default function OtpVerifyPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    timerRef.current = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [resendIn]);

  const sendOtp = async () => {
    if (!phone.trim()) return;
    setSending(true);
    try {
      const res = await authApi.sendOtp(phone.trim());
      setStep("otp");
      setResendIn(30);
      // In non-production the backend returns the OTP to ease testing.
      if (res.data?.otp) toast.success(`OTP sent (dev): ${res.data.otp}`);
      else toast.success("OTP sent to your phone");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not send OTP"));
    } finally {
      setSending(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    const res = await dispatch(verifyOtp({ phone: phone.trim(), otp: otp.trim() }));
    setVerifying(false);
    if (verifyOtp.fulfilled.match(res)) {
      toast.success("Phone verified");
      navigate("/dashboard", { replace: true });
    } else {
      toast.error((res.payload as string) || "Invalid OTP");
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="card">
        <h1 className="text-2xl font-bold text-gray-900 text-center mb-1">Login with OTP</h1>
        <p className="text-center text-sm text-gray-500 mb-6">
          {step === "phone" ? "We'll send a one-time code to your phone" : `Enter the code sent to ${phone}`}
        </p>

        {step === "phone" ? (
          <div className="space-y-4">
            <div>
              <label className="label">Phone Number</label>
              <input
                type="tel"
                className="input-field"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
              />
            </div>
            <button onClick={sendOtp} className="btn-primary w-full py-3" disabled={sending || !phone.trim()}>
              {sending ? "Sending..." : "Send OTP"}
            </button>
          </div>
        ) : (
          <form onSubmit={verify} className="space-y-4">
            <div>
              <label className="label">Enter OTP</label>
              <input
                inputMode="numeric"
                className="input-field tracking-[0.5em] text-center text-lg"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="------"
                maxLength={6}
                required
              />
            </div>
            <button type="submit" className="btn-primary w-full py-3" disabled={verifying || otp.length < 4}>
              {verifying ? "Verifying..." : "Verify & Continue"}
            </button>
            <div className="text-center text-sm">
              {resendIn > 0 ? (
                <span className="text-gray-400">Resend OTP in {resendIn}s</span>
              ) : (
                <button type="button" onClick={sendOtp} className="text-primary-600 hover:text-primary-800">
                  Resend OTP
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
