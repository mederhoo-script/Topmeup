import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type PaystackEvent = {
  event?: string;
  data?: {
    reference?: string;
    amount?: number;
    currency?: string;
  };
};

function safeHexEqual(expectedHex: string, receivedHex: string) {
  if (!/^[a-f0-9]{128}$/i.test(receivedHex)) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const received = Buffer.from(receivedHex, "hex");
  return expected.length === received.length && timingSafeEqual(expected, received);
}

function verifySignature(rawBody: string, request: NextRequest) {
  const signedHeader = request.headers.get("paystack-signature");
  const signingSecret = process.env.PAYSTACK_WEBHOOK_SECRET;

  if (signedHeader && signingSecret?.startsWith("whsec_")) {
    const fields = signedHeader.split(",").map((part) => part.trim());
    const timestamp = fields.find((part) => part.startsWith("t="))?.slice(2);
    const signatures = fields
      .filter((part) => part.startsWith("v1="))
      .map((part) => part.slice(3).split(":").at(-1) ?? "");

    const timestampNumber = Number(timestamp);
    if (
      !Number.isInteger(timestampNumber) ||
      Math.abs(Date.now() / 1000 - timestampNumber) > 300 ||
      signatures.length === 0
    ) {
      return false;
    }

    const expected = createHmac("sha512", signingSecret)
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");
    return signatures.some((signature) => safeHexEqual(expected, signature));
  }

  const legacySignature = request.headers.get("x-paystack-signature");
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!legacySignature || !secretKey) return false;

  const expected = createHmac("sha512", secretKey).update(rawBody).digest("hex");
  return safeHexEqual(expected, legacySignature);
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  if (!verifySignature(rawBody, request)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let event: PaystackEvent;
  try {
    event = JSON.parse(rawBody) as PaystackEvent;
  } catch {
    return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });
  }

  if (event.event !== "charge.success" || !event.data?.reference) {
    return NextResponse.json({ received: true });
  }

  try {
    const admin = createSupabaseAdminClient();
    const { data: transaction } = await admin
      .from("transactions")
      .select("reference, total, currency, payment_status")
      .eq("paystack_reference", event.data.reference)
      .maybeSingle();

    if (!transaction || transaction.payment_status === "paid") {
      return NextResponse.json({ received: true });
    }

    const amountMatches = event.data.amount === Math.round(Number(transaction.total) * 100);
    const currencyMatches = event.data.currency === transaction.currency;

    if (!amountMatches || !currencyMatches) {
      await admin
        .from("transactions")
        .update({ fulfilment_status: "manual_review", updated_at: new Date().toISOString() })
        .eq("reference", transaction.reference)
        .eq("payment_status", "pending");
      return NextResponse.json({ received: true });
    }

    await admin
      .from("transactions")
      .update({ payment_status: "paid", updated_at: new Date().toISOString() })
      .eq("reference", transaction.reference)
      .eq("payment_status", "pending");

    return NextResponse.json({ received: true });
  } catch {
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
