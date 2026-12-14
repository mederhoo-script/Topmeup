import "server-only";

const DEFAULT_BASE_URL = "https://simcloud.co.za";

function getBaseUrl() {
  const configured = process.env.SIMCLOUD_BASE_URL || DEFAULT_BASE_URL;
  const url = new URL(configured);

  // Keep this integration pinned to SIMcloud; never allow an environment value
  // to turn this server-side helper into an arbitrary URL fetcher.
  if (url.protocol !== "https:" || url.hostname !== "simcloud.co.za") {
    throw new Error("SIMCLOUD_BASE_URL must use https://simcloud.co.za.");
  }

  return url.origin;
}

function getToken() {
  const token = process.env.SIMCLOUD_API_TOKEN;
  if (!token) throw new Error("SIMCLOUD_API_TOKEN is not configured.");
  return token;
}

export class SimcloudError extends Error {
  constructor(
    message: string,
    public readonly statusCode = 502,
    public readonly providerCode?: string,
  ) {
    super(message);
    this.name = "SimcloudError";
  }
}

/**
 * Server-only SIMcloud request helper. Provider tokens must never reach a
 * browser response. Purchase calls must persist a unique local reference first.
 */
export async function simcloudRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  if (!path.startsWith("/api/") || path.startsWith("//")) {
    throw new Error("SIMcloud path must start with /api/.");
  }

  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  headers.set("Authorization", `Bearer ${getToken()}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${getBaseUrl()}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: init.signal ?? AbortSignal.timeout(60_000),
    });
  } catch {
    throw new SimcloudError("SIMcloud could not be reached. Please try again.", 503);
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "message" in payload &&
      typeof payload.message === "string"
        ? payload.message
        : "SIMcloud request failed.";
    throw new SimcloudError(message, response.status);
  }

  if (!payload || typeof payload !== "object") {
    throw new SimcloudError("SIMcloud returned an invalid response.");
  }

  return payload as T;
}
