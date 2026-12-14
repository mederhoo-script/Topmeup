import "server-only";

const PAYSTACK_API = "https://api.paystack.co";

function getSecretKey() {
  const key = process.env.PAYSTACK_SECRET_KEY;
  if (!key) throw new Error("PAYSTACK_SECRET_KEY is not configured.");
  return key;
}

export type PaystackTransaction = {
  status: string;
  reference: string;
  amount: number;
  currency: string;
  gateway_response?: string;
};

type PaystackResponse<T> = {
  status: boolean;
  message: string;
  data: T;
};

export async function initializePaystackTransaction(input: {
  email: string;
  amountInCents: number;
  reference: string;
  callbackUrl: string;
  metadata: Record<string, string>;
}) {
  const response = await fetch(`${PAYSTACK_API}/transaction/initialize`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getSecretKey()}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      email: input.email,
      amount: input.amountInCents,
      currency: "ZAR",
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  const result = (await response.json().catch(() => null)) as
    | PaystackResponse<{
        authorization_url: string;
        access_code: string;
        reference: string;
      }>
    | null;

  if (!response.ok || !result?.status || !result.data?.authorization_url) {
    throw new Error(result?.message || "Unable to initialize Paystack checkout.");
  }

  return result.data;
}

export async function verifyPaystackTransaction(reference: string) {
  const response = await fetch(
    `${PAYSTACK_API}/transaction/verify/${encodeURIComponent(reference)}`,
    {
      headers: {
        Authorization: `Bearer ${getSecretKey()}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    },
  );

  const result = (await response.json().catch(() => null)) as
    | PaystackResponse<PaystackTransaction>
    | null;

  if (!response.ok || !result?.status || !result.data) {
    throw new Error(result?.message || "Unable to verify the Paystack transaction.");
  }

  return result.data;
}
