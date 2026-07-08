// Razorpay checkout integration helpers (Task 52.2).
// The checkout script is loaded lazily so it does not block initial page load,
// and the integration degrades gracefully when the SDK is unavailable.

const RAZORPAY_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

export interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface RazorpayOptions {
  key: string;
  amount: number; // in paise
  currency: string;
  name: string;
  description?: string;
  order_id: string;
  handler: (response: RazorpayHandlerResponse) => void;
  prefill?: { name?: string; email?: string; contact?: string };
  notes?: Record<string, string>;
  theme?: { color?: string };
  modal?: { ondismiss?: () => void };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (response: unknown) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

let scriptPromise: Promise<boolean> | null = null;

/** Inject the Razorpay checkout script once; resolves true when ready. */
export const loadRazorpay = (): Promise<boolean> => {
  if (typeof window !== "undefined" && window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

  return scriptPromise;
};

/**
 * Open the Razorpay checkout modal. Returns the signed handshake on success,
 * or rejects with "dismissed" / "failed" / "unavailable".
 */
export const openRazorpayCheckout = (
  options: Omit<RazorpayOptions, "handler" | "modal">
): Promise<RazorpayHandlerResponse> =>
  new Promise(async (resolve, reject) => {
    const ready = await loadRazorpay();
    if (!ready || !window.Razorpay) {
      reject(new Error("unavailable"));
      return;
    }
    const rzp = new window.Razorpay({
      ...options,
      handler: (response) => resolve(response),
      modal: { ondismiss: () => reject(new Error("dismissed")) },
    });
    rzp.on("payment.failed", () => reject(new Error("failed")));
    rzp.open();
  });
