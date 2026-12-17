import type { SignInProvider } from "@mission-complete/core";
import { createAuthClient } from "better-auth/client";
import { anonymousClient } from "better-auth/client/plugins";
import { ApiRequestError } from "./api";

/** Better Auth's client, for the API's /api/auth routes on this same site. */
export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [anonymousClient()],
});

export type Session = NonNullable<typeof authClient.$Infer.Session>;
export type SessionUser = Session["user"];

export const PROVIDER_NAMES: Record<SignInProvider, string> = {
  google: "Google",
  discord: "Discord",
  twitch: "Twitch",
};

interface AuthError {
  status: number;
  message?: string | undefined;
  code?: string | undefined;
}

/** Better Auth's client returns its errors. This throws them, like the rest of the app's requests. */
export async function orThrow<T>(
  request: Promise<{ data: T; error: null } | { data: null; error: AuthError }>,
): Promise<T> {
  const result = await request;
  if (result.error) {
    const { status, code, message } = result.error;
    throw new ApiRequestError(
      status,
      code ?? "auth",
      message ?? "Something went wrong. Try again.",
    );
  }
  return result.data;
}

/** What signing in does with a guest's progress, wherever guests are asked to sign in. */
export const GUEST_SIGN_IN_NOTE =
  "Your progress is only saved in this browser. Sign in to keep it on every device. If your account already has progress, it replaces this guest's.";

/** What to tell a player whose sign-in came back with an error code. */
export function signInErrorMessage(code: string): string {
  switch (code) {
    case "access_denied":
      return "Sign-in was cancelled.";
    case "account_not_linked":
      return "That email address already belongs to an account that signs in another way. Use that sign-in method instead.";
    case "email_not_found":
      return "That account has no email address, and signing in needs one.";
    default:
      return "Sign-in didn't finish. Try again.";
  }
}
