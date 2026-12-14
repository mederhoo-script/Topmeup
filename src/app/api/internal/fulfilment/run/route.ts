import { NextRequest, NextResponse } from "next/server";
import { SimcloudError, simcloudRequest } from "@/lib/simcloud";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Topup = {
  id: string;
  reference: string;
  service: "airtime" | "data" | "electricity" | "voucher";
  recipient: string | null;
  meter_number: string | null;
  network: string | null;
  product_id: number | null;
  amount: number;
  payment_status: string;
  fulfilment_status: string;
  provider_submission_state: string;
  provider_request_id: string | null;
  provider_order_id: string | null;
  provider_client_reference: string | null;
  provider_service: string | null;
};
type RechargeReceipt = { status?: string; request_id?: number; reference?: string };
type ElectricityReceipt = { status?: string; order_id?: number; client_reference?: string };
type VasReceipt = { status?: string; order_id?: number; transaction_id?: string };
type RechargeStatus = { status?: string; error?: string };
type ElectricityStatus = {
  status?: string; message?: string; entry_instructions?: string;
  recharge_pin_information?: Array<{ entry_order?: number | null; description?: string; pin?: string; units?: string }>;
  transaction_details?: Record<string, unknown>;
};
type VasStatus = {
  status?: string; process_status?: string; message?: string;
  vouchers?: Array<{ voucher_type?: string | null; voucher_code?: string; value?: number | null; expiry_date?: string | null }>;
};

const nowIso = () => new Date().toISOString();
const nextPoll = (seconds = 20) => new Date(Date.now() + seconds * 1000).toISOString();
function rows<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  return value ? [value as T] : [];
}

async function submitPaidTransaction(admin: ReturnType<typeof createSupabaseAdminClient>, row: Topup) {
  try {
    if (!row.recipient && row.service !== "voucher") {
      throw new Error("Recipient mobile number is missing from the paid transaction.");
    }

    if (row.service === "airtime" || row.service === "data") {
      if (!row.network) throw new Error("Network is missing from the paid transaction.");
      const endpoint = row.service === "airtime" ? "/api/airtime.php" : "/api/data.php";
      const response = await simcloudRequest<RechargeReceipt>(endpoint, {
        method: "POST",
        body: JSON.stringify({
          msisdn: row.recipient,
          network: row.network,
          amount: Number(row.amount),
          reference: row.reference,
        }),
      });
      if (response.status !== "success" || !response.request_id) {
        throw new Error("SIMcloud did not return a valid recharge request ID.");
      }
      const { error } = await admin.from("transactions").update({
        fulfilment_status: "pending",
        provider_submission_state: "submitted",
        provider_service: row.service,
        provider_request_id: String(response.request_id),
        provider_client_reference: response.reference ?? row.reference,
        next_status_check_at: nextPoll(20),
        fulfilment_error: null,
        updated_at: nowIso(),
      }).eq("id", row.id).eq("provider_submission_state", "submitting");
      if (error) throw error;
      return "submitted";
    }

    if (row.service === "electricity") {
      if (!row.meter_number) throw new Error("Meter number is missing from the paid transaction.");
      const response = await simcloudRequest<ElectricityReceipt>("/api/electricity.php", {
        method: "POST",
        body: JSON.stringify({
          meter_number: row.meter_number,
          amount: Number(row.amount),
          client_reference: row.reference,
          recipient: row.recipient,
          send_sms: false,
        }),
      });
      if (!["success", "pending"].includes(String(response.status))) {
        throw new Error("SIMcloud did not accept the electricity order.");
      }
      const { error } = await admin.from("transactions").update({
        fulfilment_status: "pending",
        provider_submission_state: "submitted",
        provider_service: "electricity",
        provider_order_id: response.order_id ? String(response.order_id) : null,
        provider_client_reference: response.client_reference ?? row.reference,
        next_status_check_at: nextPoll(20),
        fulfilment_error: null,
        updated_at: nowIso(),
      }).eq("id", row.id).eq("provider_submission_state", "submitting");
      if (error) throw error;
      return "submitted";
    }

    if (!row.product_id) throw new Error("Voucher product is missing from the paid transaction.");
    const response = await simcloudRequest<VasReceipt>("/api/vas.php", {
      method: "POST",
      body: JSON.stringify({
        product_id: row.product_id,
        amount: Number(row.amount),
        reference: row.reference,
      }),
    });
    if (response.status !== "success" || !response.order_id) {
      throw new Error("SIMcloud did not return a valid voucher order ID.");
    }
    const { error } = await admin.from("transactions").update({
      fulfilment_status: "pending",
      provider_submission_state: "submitted",
      provider_service: "vas",
      provider_order_id: String(response.order_id),
      provider_client_reference: response.transaction_id ?? row.reference,
      next_status_check_at: nextPoll(20),
      fulfilment_error: null,
      updated_at: nowIso(),
    }).eq("id", row.id).eq("provider_submission_state", "submitting");
    if (error) throw error;
    return "submitted";
  } catch (error) {
    // An uncertain POST outcome is never resubmitted automatically.
    const definitiveRejection = error instanceof SimcloudError && error.statusCode === 400;
    await admin.from("transactions").update({
      fulfilment_status: definitiveRejection ? "failed" : "manual_review",
      provider_submission_state: "unknown",
      fulfilment_error: error instanceof Error ? error.message.slice(0, 500) : "Unknown provider submission error.",
      next_status_check_at: null,
      updated_at: nowIso(),
    }).eq("id", row.id).eq("provider_submission_state", "submitting");
    return definitiveRejection ? "failed" : "manual_review";
  }
}

async function checkPendingTransaction(admin: ReturnType<typeof createSupabaseAdminClient>, row: Topup) {
  try {
    if (row.provider_service === "airtime" || row.provider_service === "data") {
      if (!row.provider_request_id) throw new Error("Provider request ID is missing.");
      const endpoint = row.provider_service === "airtime" ? "/api/airtime.php" : "/api/data.php";
      const result = await simcloudRequest<RechargeStatus>(
        `${endpoint}?request_id=${encodeURIComponent(row.provider_request_id)}`,
      );
      if (result.status === "delivered") {
        await admin.from("transactions").update({
          fulfilment_status: "successful", fulfilled_at: nowIso(),
          next_status_check_at: null, fulfilment_error: null,
          delivery_details: { provider_status: result.status }, updated_at: nowIso(),
        }).eq("id", row.id).eq("fulfilment_status", "pending");
        return "successful";
      }
      if (result.status === "failed") {
        await admin.from("transactions").update({
          fulfilment_status: "failed", next_status_check_at: null,
          fulfilment_error: result.error ?? "SIMcloud reported that the recharge failed.",
          updated_at: nowIso(),
        }).eq("id", row.id).eq("fulfilment_status", "pending");
        return "failed";
      }
    } else if (row.provider_service === "electricity") {
      if (!row.provider_client_reference) throw new Error("Electricity client reference is missing.");
      const result = await simcloudRequest<ElectricityStatus>(
        `/api/electricity.php?client_reference=${encodeURIComponent(row.provider_client_reference)}`,
      );
      if (result.status === "success") {
        await admin.from("transactions").update({
          fulfilment_status: "successful", fulfilled_at: nowIso(),
          next_status_check_at: null, fulfilment_error: null,
          delivery_details: {
            entry_instructions: result.entry_instructions ?? null,
            recharge_pin_information: result.recharge_pin_information ?? [],
            transaction_details: result.transaction_details ?? null,
          },
          updated_at: nowIso(),
        }).eq("id", row.id).eq("fulfilment_status", "pending");
        return "successful";
      }
      if (result.status === "failed" || result.status === "cancelled") {
        await admin.from("transactions").update({
          fulfilment_status: "failed", next_status_check_at: null,
          fulfilment_error: result.message ?? "SIMcloud reported that the electricity order failed.",
          delivery_details: { transaction_details: result.transaction_details ?? null },
          updated_at: nowIso(),
        }).eq("id", row.id).eq("fulfilment_status", "pending");
        return "failed";
      }
    } else if (row.provider_service === "vas") {
      if (!row.provider_order_id) throw new Error("Voucher order ID is missing.");
      const result = await simcloudRequest<VasStatus>(
        `/api/vas.php?order_id=${encodeURIComponent(row.provider_order_id)}`,
      );
      if (result.process_status === "Completed" && result.status === "success") {
        await admin.from("transactions").update({
          fulfilment_status: "successful", fulfilled_at: nowIso(),
          next_status_check_at: null, fulfilment_error: null,
          delivery_details: { vouchers: result.vouchers ?? [] }, updated_at: nowIso(),
        }).eq("id", row.id).eq("fulfilment_status", "pending");
        return "successful";
      }
      if (result.process_status === "Failed" || result.status === "failed") {
        await admin.from("transactions").update({
          fulfilment_status: "failed", next_status_check_at: null,
          fulfilment_error: result.message ?? "SIMcloud reported that the voucher order failed.",
          updated_at: nowIso(),
        }).eq("id", row.id).eq("fulfilment_status", "pending");
        return "failed";
      }
    }

    await admin.from("transactions").update({
      next_status_check_at: nextPoll(45), updated_at: nowIso(),
    }).eq("id", row.id).eq("fulfilment_status", "pending");
    return "pending";
  } catch (error) {
    await admin.from("transactions").update({
      next_status_check_at: nextPoll(90),
      fulfilment_error: error instanceof Error ? error.message.slice(0, 500) : "Provider status check failed.",
      updated_at: nowIso(),
    }).eq("id", row.id).eq("fulfilment_status", "pending");
    return "pending";
  }
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const admin = createSupabaseAdminClient();
    const summary = { submitted: 0, successful: 0, failed: 0, pending: 0, manual_review: 0 };

    // A worker crash after claiming but before recording a provider response is
    // ambiguous. Move stale claims to manual review rather than resubmitting.
    await admin.from("transactions").update({
      fulfilment_status: "manual_review",
      provider_submission_state: "unknown",
      fulfilment_error: "Worker stopped during provider submission; reconcile with SIMcloud before any retry.",
      updated_at: nowIso(),
    }).eq("payment_status", "paid")
      .eq("fulfilment_status", "not_submitted")
      .eq("provider_submission_state", "submitting")
      .lt("fulfilment_attempted_at", new Date(Date.now() - 5 * 60_000).toISOString());

    const { data: queue, error: queueError } = await admin
      .from("transactions").select("reference")
      .eq("payment_status", "paid").eq("fulfilment_status", "not_submitted")
      .eq("provider_submission_state", "not_started")
      .order("created_at", { ascending: true }).limit(10);
    if (queueError) throw queueError;

    for (const item of queue ?? []) {
      const { data, error } = await admin.rpc("claim_paid_topup", { p_reference: item.reference });
      if (error) throw error;
      for (const row of rows<Topup>(data)) {
        const result = await submitPaidTransaction(admin, row);
        if (result in summary) summary[result as keyof typeof summary]++;
      }
    }

    const { data: dueRows, error: dueError } = await admin.rpc("claim_due_topup_checks", { p_limit: 20 });
    if (dueError) throw dueError;
    for (const row of rows<Topup>(dueRows)) {
      const result = await checkPendingTransaction(admin, row);
      if (result in summary) summary[result as keyof typeof summary]++;
    }

    return NextResponse.json({ ok: true, processed: summary, checkedAt: nowIso() });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Fulfilment worker failed." },
      { status: 500 },
    );
  }
}
