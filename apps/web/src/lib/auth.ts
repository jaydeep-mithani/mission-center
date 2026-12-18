import type { SignInProvider } from "@mission-complete/core";
import { createAuthClient } from "better-auth/client";
import { anonymousClient, emailOTPClient, usernameClient } from "better-auth/client/plugins";
import { ApiRequestError } from "./api";

/** Better Auth's client, for the API's /api/auth routes on this same site. */
export const authClient = createAuthClient({
  basePath: "/api/auth",
  plugins: [anonymousClient(), emailOTPClient(), usernameClient()],
});

export type Session = NonNullable<typeof authClient.$Infer.Session>;
export type SessionUser = Session["user"];

/** What to call a signed-in player: their display name, or their handle until they pick one. */
export function displayName(user: SessionUser): string {
  return user.name || (user.displayUsername ? `@${user.displayUsername}` : "Player");
}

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

/** Better Auth's own messages, in the app's words. The API's own are already. */
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  INVALID_OTP: "That code isn't right. Check it and try again.",
  OTP_EXPIRED: "That code has expired. Send a new one.",
  TOO_MANY_ATTEMPTS: "That code has had too many wrong tries. Send a new one.",
  INVALID_EMAIL: "Enter a whole email address, like name@example.com.",
  USERNAME_IS_ALREADY_TAKEN: "That handle is taken. Try another.",
  USERNAME_TOO_SHORT: "Use at least 3 characters.",
  USERNAME_TOO_LONG: "Use 20 characters or fewer.",
  INVALID_USERNAME: "Use only letters, numbers and underscores.",
  MISSING_RESPONSE: "The bot check hasn't finished. Wait a moment, then try again.",
  VERIFICATION_FAILED: "The bot check didn't pass. Reload the page and try again.",
};

/** Better Auth's client returns its errors. This throws them, like the rest of the app's requests. */
export async function orThrow<T>(
  request: Promise<{ data: T; error: null } | { data: null; error: AuthError }>,
): Promise<T> {
  const result = await request;
  if (result.error) {
    const { status, code, message } = result.error;
    const known = code ? AUTH_ERROR_MESSAGES[code] : undefined;
    // Better Auth's limit on attempts from one network answers with no code.
    const tooMany =
      status === 429 && !code ? "Too many tries. Wait a minute, then try again." : undefined;
    throw new ApiRequestError(
      status,
      code ?? "auth",
      known ?? tooMany ?? message ?? "Something went wrong. Try again.",
    );
  }
  return result.data;
}

/** What signing in does with a guest's progress, wherever guests are asked to sign in. */
export const GUEST_SIGN_IN_NOTE =
  "Your progress is only saved in this browser. Sign in to keep it on every device. If your account already has progress, it replaces this guest's.";

/** How long to wait before another code can be sent to the same address. */
export const RESEND_SECONDS = 60;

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
