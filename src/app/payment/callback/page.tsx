"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, CircleAlert, Clock3, LoaderCircle } from "lucide-react";

type Verification = {
  status?: "paid" | "failed" | "pending" | "review";
  error?: string;
  message?: string;
};

export default function PaymentCallbackPage() {
  const [result, setResult] = useState<Verification | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get("reference");
    if (!reference) {
      setResult({ status: "review", message: "We could not find a payment reference for this checkout." });
      setLoading(false);
      return;
    }

    let active = true;
    fetch(`/api/paystack/verify?reference=${encodeURIComponent(reference)}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        const payload = (await response.json()) as Verification;
        if (!response.ok && !payload.status) {
          throw new Error(payload.error || payload.message || "We could not verify this payment.");
        }
        return payload;
      })
      .then((payload) => {
        if (active) setResult(payload);
      })
      .catch((error: unknown) => {
        if (active) {
          setResult({
            status: "review",
            message: error instanceof Error ? error.message : "Payment verification is temporarily unavailable.",
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const status = result?.status;
  const Icon = status === "paid" ? CheckCircle2 : status === "failed" ? CircleAlert : Clock3;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-12">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl shadow-slate-200/60">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
          {loading ? <LoaderCircle className="animate-spin" size={27} /> : <Icon size={27} />}
        </div>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.18em] text-blue-600">Topmeup checkout</p>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950">
          {loading
            ? "Checking your payment"
            : status === "paid"
              ? "Payment confirmed"
              : status === "failed"
                ? "Payment not completed"
                : "Payment needs checking"}
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          {loading
            ? "Please wait while we confirm the transaction with Paystack."
            : status === "paid"
              ? "Paystack has confirmed your payment. Your order status will be updated separately as fulfilment is processed."
              : result?.message || result?.error || "Your payment status is not final yet. Please check again shortly."}
        </p>
        <Link href="/" className="mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-700">
          <ArrowLeft size={16} /> Back to Topmeup
        </Link>
      </section>
    </main>
  );
}
