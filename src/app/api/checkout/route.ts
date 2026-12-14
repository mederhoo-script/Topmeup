import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { simcloudRequest } from "@/lib/simcloud";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { initializePaystackTransaction } from "@/lib/paystack";

type CheckoutInput = {
  service?: unknown;
  email?: unknown;
  recipient?: unknown;
  meterNumber?: unknown;
  network?: unknown;
  amount?: unknown;
  productId?: unknown;
  idempotencyKey?: unknown;
};
type Service = "airtime" | "data" | "electricity" | "voucher";
type DataProduct = { product_id: number; network: string; amount: number | string; sellvalue?: number | string };
type VoucherProduct = { product_id: number; available_amounts: number[] };

function isEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}
function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function normaliseNetwork(value: string) {
  return value.trim().toLowerCase().replace(/^(pd-|p-)/, "").replace(/cell-c|cell c/g, "cellc");
}
function isSouthAfricanMobile(value: string) {
  return /^(?:0|\+27|27)?[0-9]{9}$/.test(value.replace(/[\s-]/g, ""));
}

export async function POST(request: NextRequest) {
  if (process.env.PAYMENTS_ENABLED !== "true") {
    return NextResponse.json(
      { error: "Checkout is temporarily unavailable while fulfilment setup is being completed." },
      { status: 503 },
    );
  }

  let input: CheckoutInput;
  try {
    input = (await request.json()) as CheckoutInput;
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  const requestedService = input.service;
  if (!["airtime", "data", "electricity", "voucher"].includes(String(requestedService))) {
    return NextResponse.json({ error: "Choose a valid service." }, { status: 400 });
  }
  const service = requestedService as Service;
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const recipient = typeof input.recipient === "string" ? input.recipient.replace(/[\\s-]/g, "") : "";
  const meterNumber =
    typeof input.meterNumber === "string" ? input.meterNumber.replace(/[\s-]/g, "") : "";
  const network = typeof input.network === "string" ? input.network.trim().toLowerCase() : "";
  const amount = typeof input.amount === "number" ? input.amount : Number(input.amount);
  const productId = Number(input.productId);
  const idempotencyKey =
    typeof input.idempotencyKey === "string" ? input.idempotencyKey : "";

  if (!isEmail(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (!isUuid(idempotencyKey)) {
    return NextResponse.json({ error: "A valid checkout idempotency key is required." }, { status: 400 });
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10000 || Math.round(amount * 100) !== amount * 100) {
    return NextResponse.json({ error: "Enter a valid amount with no more than two decimal places." }, { status: 400 });
  }
  if ((service === "airtime" || service === "data") && !isSouthAfricanMobile(recipient)) {
    return NextResponse.json({ error: "Enter a valid South African mobile number." }, { status: 400 });
  }
  if (service === "electricity" && (!/^[A-Za-z0-9]{1,50}$/.test(meterNumber) || !isSouthAfricanMobile(recipient))) {
    return NextResponse.json(
      { error: "Enter a valid meter number and a South African mobile number for order updates." },
      { status: 400 },
    );
  }
  if (service === "electricity" && (!Number.isInteger(amount) || amount < 11 || amount > 1000)) {
    return NextResponse.json({ error: "Electricity purchases must be whole-rand amounts between R11 and R1,000." }, { status: 400 });
  }
  if (service === "airtime" && amount > 999) {
    return NextResponse.json({ error: "Airtime purchases cannot exceed R999." }, { status: 400 });
  }

  const airtimeNetworks = ["mtn", "p-mtn", "vodacom", "p-vodacom", "cellc", "cell-c", "cell c", "p-cellc", "telkom", "heita", "p-heita"];
  if (service === "airtime" && !airtimeNetworks.includes(network)) {
    return NextResponse.json({ error: "Choose a supported mobile network." }, { status: 400 });
  }

  try {
    if (service === "data") {
      if (!network) {
        return NextResponse.json({ error: "Choose a data bundle." }, { status: 400 });
      }
      const catalogue = await simcloudRequest<{ status: string; products?: DataProduct[] }>(
        "/api/data.php?products=1",
      );
      const match = catalogue.products?.some(
        (item) =>
          normaliseNetwork(item.network) === normaliseNetwork(network) &&
          Number(item.sellvalue ?? item.amount) === amount,
      );
      if (catalogue.status !== "success" || !match) {
        return NextResponse.json(
          { error: "That data bundle is not currently available. Refresh the catalogue and try again." },
          { status: 400 },
        );
      }
    }

    if (service === "voucher") {
      if (!Number.isInteger(productId) || productId <= 0) {
        return NextResponse.json({ error: "Choose a valid voucher product." }, { status: 400 });
      }
      const catalogue = await simcloudRequest<{ status: string; products?: VoucherProduct[] }>(
        "/api/vas.php",
      );
      const product = catalogue.products?.find((item) => item.product_id === productId);
      if (catalogue.status !== "success" || !product || !product.available_amounts.includes(amount)) {
        return NextResponse.json(
          { error: "That voucher or denomination is no longer available." },
          { status: 400 },
        );
      }
    }

    if (service === "electricity") {
      const meterCheck = await simcloudRequest<{
        status: string; supported?: boolean | null; message?: string;
      }>(`/api/electricity.php?meter_number=${encodeURIComponent(meterNumber)}`);
      if (meterCheck.status !== "success" || meterCheck.supported !== true) {
        return NextResponse.json(
          { error: meterCheck.message || "This meter could not be confirmed as supported." },
          { status: meterCheck.status === "unsupported" ? 400 : 503 },
        );
      }
    }

    const admin = createSupabaseAdminClient();
    const reference = `TM${randomUUID().replace(/-/g, "").toUpperCase()}`;
    const { data: inserted, error: insertError } = await admin
      .from("transactions")
      .insert({
        reference,
        idempotency_key: idempotencyKey,
        customer_email: email,
        service,
        recipient: recipient || null,
        meter_number: meterNumber || null,
        network: network || null,
        product_id: Number.isInteger(productId) && productId > 0 ? productId : null,
        amount,
        fee: 0,
        total: amount,
        currency: "ZAR",
        payment_status: "pending",
        fulfilment_status: "not_submitted",
      })
      .select("id, reference")
      .single();

    if (insertError || !inserted) {
      const { data: existing } = await admin
        .from("transactions")
        .select("reference, paystack_authorization_url, payment_status")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();

      if (existing?.paystack_authorization_url && existing.payment_status === "pending") {
        return NextResponse.json({
          reference: existing.reference,
          authorizationUrl: existing.paystack_authorization_url,
        });
      }
      return NextResponse.json(
        { error: "This checkout is already being processed. Please wait and try again." },
        { status: 409 },
      );
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
    if (!siteUrl) throw new Error("NEXT_PUBLIC_SITE_URL is not configured.");

    const payment = await initializePaystackTransaction({
      email,
      amountInCents: Math.round(amount * 100),
      reference,
      callbackUrl: new URL("/payment/callback", siteUrl).toString(),
      metadata: { transaction_reference: reference, service },
    });
    if (payment.reference !== reference) {
      throw new Error("Paystack returned a reference that did not match the checkout.");
    }

    const { error: updateError } = await admin
      .from("transactions")
      .update({
        paystack_reference: payment.reference,
        paystack_access_code: payment.access_code,
        paystack_authorization_url: payment.authorization_url,
        updated_at: new Date().toISOString(),
      })
      .eq("id", inserted.id);

    if (updateError) {
      throw new Error("Checkout was initialized but could not be saved. Contact support with your reference.");
    }

    return NextResponse.json({
      reference: payment.reference,
      authorizationUrl: payment.authorization_url,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to start checkout." },
      { status: 502 },
    );
  }
}
