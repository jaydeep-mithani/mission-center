import type { ApiErrorBody } from "@mission-complete/core";
import type { ContentfulStatusCode } from "hono/utils/http-status";

/** An error the API reports to the caller as it is: a status, a stable code and a readable message. */
export class ApiError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: string;

  constructor(status: ContentfulStatusCode, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export const notFound = (message: string) => new ApiError(404, "not_found", message);

export function errorBody(
  code: string,
  message: string,
  issues?: { path: string; message: string }[],
): ApiErrorBody {
  return { error: { code, message, ...(issues ? { issues } : {}) } };
}
