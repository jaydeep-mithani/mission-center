import type { ApiErrorBody } from "@mission-complete/core";

/** An error answer from the API, with its status and stable error code. */
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

/** Sent with every request so "once a day" rewards follow the player's own calendar. */
export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

interface RequestOptions {
  method?: "GET" | "POST" | "DELETE";
  json?: unknown;
  signal?: AbortSignal;
}

export async function api<T>(path: string, { method = "GET", json, signal }: RequestOptions = {}) {
  const headers: Record<string, string> = { Accept: "application/json", "X-Timezone": timeZone };
  if (json !== undefined) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: json === undefined ? null : JSON.stringify(json),
      signal: signal ?? null,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiRequestError(0, "offline", "Can't reach Mission Complete. Check your connection.");
  }

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (body as Partial<ApiErrorBody> | null)?.error;
    throw new ApiRequestError(
      response.status,
      error?.code ?? "unknown",
      error?.message ?? "Something went wrong. Try again.",
    );
  }
  return body as T;
}

export const isSignedOut = (error: unknown) =>
  error instanceof ApiRequestError && error.status === 401;
