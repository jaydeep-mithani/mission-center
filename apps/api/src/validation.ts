import type { Context } from "hono";
import { errorBody } from "./errors";

interface ValidationOutcome {
  success: boolean;
  error?: { issues: readonly { path: readonly PropertyKey[]; message: string }[] };
}

/** Hook for zValidator: a failed validation becomes a 400 that lists every problem. */
export function onInvalid(result: ValidationOutcome, c: Context) {
  if (result.success || !result.error) return;
  const issues = result.error.issues.map((issue) => ({
    path: issue.path.map(String).join("."),
    message: issue.message,
  }));
  return c.json(
    errorBody("invalid_request", issues[0]?.message ?? "That request isn't valid.", issues),
    400,
  );
}
