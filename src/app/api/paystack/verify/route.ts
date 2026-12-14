import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { verifyPaystackTransaction } from "@/lib/paystack";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const reference = request.nextUrl.searchParams.get("reference")?.trim() ?? "";
  if (!/^TM[A-Z0-9]{32}$/.test(reference)) {
    return NextResponse.json({ error: "A valid payment reference is required." }, { status: 400 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: transaction, error } = await admin
      .from("transactions")
      .select("reference, total, currency, payment_status")
      .eq("paystack_reference", reference)
      .maybeSingle();

    if (error || !transaction) {
      return NextResponse.json({ error: "Payment reference not found." }, { status: 404 });
    }
    if (transaction.payment_status === "paid") {
      return NextResponse.json({ status: "paid", reference });
    }

    const payment = await verifyPaystackTransaction(reference);
    const amountMatches = payment.amount === Math.round(Number(transaction.total) * 100);
    const currencyMatches = payment.currency === transaction.currency;

    if (
      payment.reference !== reference ||
      !amountMatches ||
      !currencyMatches
    ) {
      await admin
        .from("transactions")
        .update({ fulfilment_status: "manual_review", updated_at: new Date().toISOString() })
        .eq("reference", transaction.reference)
        .eq("payment_status", "pending");

      return NextResponse.json(
        { status: "review", message: "Payment details need to be checked before fulfilment." },
        { status: 409 },
      );
    }

    if (payment.status === "success") {
      await admin
        .from("transactions")
        .update({ payment_status: "paid", updated_at: new Date().toISOString() })
        .eq("reference", transaction.reference)
        .eq("payment_status", "pending");
      return NextResponse.json({ status: "paid", reference });
    }

    if (payment.status === "failed" || payment.status === "abandoned") {
      await admin
        .from("transactions")
        .update({ payment_status: "failed", updated_at: new Date().toISOString() })
        .eq("reference", transaction.reference)
        .eq("payment_status", "pending");
      return NextResponse.json({ status: "failed", reference });
    }

    return NextResponse.json({ status: "pending", reference });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to verify payment." },
      { status: 502 },
    );
  }
}
