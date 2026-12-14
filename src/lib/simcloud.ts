import "server-only";

const baseUrl = (process.env.SIMCLOUD_BASE_URL || "https://simcloud.co.za").replace(/\/$/, "");

function getToken() {
  const token = process.env.SIMCLOUD_API_TOKEN;
  if (!token) throw new Error("SIMCLOUD_API_TOKEN is not configured.");
  return token;
}

/**
 * Server-only SIMcloud request helper.
 * Add endpoint-specific functions only after validating request/response schemas
 * against the provider's current OpenAPI specification.
 */
export async function simcloudRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!path.startsWith("/api/")) throw new Error("SIMcloud path must start with /api/.");
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
      ...init.headers,
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`SIMcloud request failed with HTTP ${response.status}.`);
  }
  return payload as T;
}
