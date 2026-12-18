import {
  CODE_MINUTES,
  HANDLE_MAX,
  HANDLE_MIN,
  SIGN_IN_PROVIDERS,
  displayNameProblem,
  handleProblem,
  tidyDisplayName,
  type SignInProvider,
} from "@mission-complete/core";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { anonymous } from "better-auth/plugins/anonymous";
import { captcha } from "better-auth/plugins/captcha";
import { emailOTP } from "better-auth/plugins/email-otp";
import { username } from "better-auth/plugins/username";
import { and, eq, ne, sql } from "drizzle-orm";
import type { Player } from "./context";
import type { Database } from "./db";
import { accounts, players, rateLimits, sessions, users, verifications } from "./db/schema";
import type { Mailer } from "./email/mailer";
import { codeEmail, emailChangedEmail } from "./email/templates";
import { handles } from "./handles";
import { transferPlayer } from "./services/players";

/** What guests are called until they sign in. */
export const GUEST_NAME = "Guest";

/** Codes one address can be sent in an hour, wherever they're asked for: nobody floods an inbox. */
export const CODES_PER_ADDRESS_PER_HOUR = 5;

/**
 * Requests whose code couldn't be sent, and the error to answer with. Better Auth logs a failed send
 * and answers as if it worked, which would leave people waiting for a code that isn't coming.
 */
const unsentCodes = new WeakMap<Request, APIError>();

export interface ProviderKeys {
  clientId: string;
  clientSecret: string;
}

export type ProviderKeysByName = Partial<Record<SignInProvider, ProviderKeys>>;

/** Signing in with a code sent by email. */
export interface EmailSignIn {
  mailer: Mailer;
  /**
   * Cloudflare Turnstile's secret key. With it, asking for a code needs a passed bot check, so the
   * form can't be used to flood inboxes or use up the day's email.
   */
  turnstileSecretKey?: string;
}

export interface AuthConfig {
  db: Database;
  /** The site's address, such as http://localhost:5173. Providers send players back to it. */
  baseURL: string;
  /** Signs the session cookies: 32 random characters or more. */
  secret: string;
  /** Keys for the sign-in providers that are set up. Guests don't need any. */
  providers: ProviderKeysByName;
  /** Signing in with a code sent by email. Without it, there are guests and the providers. */
  email?: EmailSignIn;
  /** Other addresses the site is opened from, such as http://127.0.0.1:5173 locally. */
  trustedOrigins?: string[];
  /**
   * Limits sign-in attempts per visitor, counted in the database so every Worker instance sees
   * the same numbers. Names the header that carries the visitor's IP address.
   */
  rateLimit?: { ipHeader: string };
  /**
   * Keeps a task going after the response is sent, for emails that needn't hold it up. Without
   * it, the response waits for them.
   */
  background?: (task: Promise<unknown>) => void;
  /**
   * Local development only. The player that played before accounts existed, which the first user
   * created takes over.
   */
  adoptPlayerId?: string;
}

/**
 * Reads `AUTH_<PROVIDER>_CLIENT_ID` and `AUTH_<PROVIDER>_CLIENT_SECRET` for each provider, skipping
 * any half set. The prefix keeps Twitch sign-in apart from the IGDB keys, which Twitch also issues.
 */
export function providerKeysFromEnv(env: Record<string, unknown>): ProviderKeysByName {
  const keys: ProviderKeysByName = {};
  for (const provider of SIGN_IN_PROVIDERS) {
    const prefix = `AUTH_${provider.toUpperCase()}`;
    const clientId = env[`${prefix}_CLIENT_ID`];
    const clientSecret = env[`${prefix}_CLIENT_SECRET`];
    if (
      typeof clientId === "string" &&
      clientId &&
      typeof clientSecret === "string" &&
      clientSecret
    ) {
      keys[provider] = { clientId, clientSecret };
    }
  }
  return keys;
}

/**
 * Sign-in for Mission Complete, with Better Auth: guests, a code sent by email when there's a way to
 * send one, and Google, Discord and Twitch for the providers that have keys. Serves /api/auth/*.
 */
export function createAuth({
  db,
  baseURL,
  secret,
  providers,
  email,
  trustedOrigins,
  rateLimit,
  background,
  adoptPlayerId,
}: AuthConfig) {
  const later = async (task: Promise<unknown>) => {
    const logged = task.catch((error: unknown) => console.error("Background work failed:", error));
    if (background) background(logged);
    else await logged;
  };

  return betterAuth({
    appName: "Mission Complete",
    baseURL,
    basePath: "/api/auth",
    secret,
    ...(trustedOrigins ? { trustedOrigins } : {}),
    database: drizzleAdapter(db, {
      provider: "pg",
      usePlural: true,
      schema: { users, sessions, accounts, verifications, rateLimits },
    }),
    socialProviders: providers,
    account: { encryptOAuthTokens: true },
    user: { deleteUser: { enabled: true } },
    // A year from the last visit, instead of Better Auth's week. A guest's session is the only way
    // back to their progress.
    session: { expiresIn: 365 * 24 * 60 * 60 },
    // Better Auth's cookie cache stays off, so every session is checked in the database. With it,
    // a session ended on another device still looked signed in here for minutes, and couldn't
    // start a new guest either.
    rateLimit: {
      enabled: rateLimit !== undefined,
      storage: "database",
      // Asked on every page load, and it only reads.
      customRules: { "/get-session": false },
    },
    ...(rateLimit ? { advanced: { ipAddress: { ipAddressHeaders: [rateLimit.ipHeader] } } } : {}),
    // A failed sign-in returns to the app, which explains it, instead of Better Auth's error page.
    onAPIError: { errorURL: new URL("/", baseURL).href },
    // There are no passwords: the username plugin's sign-in and the email plugin's password resets
    // need one. Checking a code without using it isn't needed either.
    disabledPaths: [
      "/sign-in/username",
      "/email-otp/request-password-reset",
      "/forget-password/email-otp",
      "/email-otp/reset-password",
      "/email-otp/check-verification-otp",
    ],
    plugins: [
      anonymous({
        generateName: () => GUEST_NAME,
        // Moves the guest's progress to the account, unless it has its own. The guest is deleted
        // straight after this, either way.
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          await transferPlayer(db, anonymousUser.user.id, newUser.user);
        },
      }),
      // Before the username plugin: see handles.ts.
      handles(),
      username({
        minUsernameLength: HANDLE_MIN,
        maxUsernameLength: HANDLE_MAX,
        usernameValidator: (handle) => handleProblem(handle) === null,
      }),
      ...(email ? emailPlugins(db, baseURL, email) : []),
    ],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        const body = (ctx.body ?? {}) as Record<string, unknown>;
        if (ctx.path === "/email-otp/send-verification-otp" && body.type !== "sign-in") {
          // Codes that aren't for signing in go only to the signed-in account's own address.
          // Better Auth sends them only to addresses that have an account, so the time a request
          // took would otherwise tell anyone whether an address has one.
          const session = await getSessionFromCtx(ctx);
          const own =
            body.type === "email-verification" &&
            session &&
            !session.user.isAnonymous &&
            typeof body.email === "string" &&
            body.email.toLowerCase() === session.user.email.toLowerCase();
          if (!own) {
            throw new APIError("FORBIDDEN", {
              code: "CODE_NOT_ALLOWED",
              message: "That kind of code only goes to your own address, once you're signed in.",
            });
          }
        }
        // Counted before Better Auth makes the code, so going over leaves the last one working.
        const codeTo =
          ctx.path === "/email-otp/send-verification-otp"
            ? body.email
            : ctx.path === "/email-otp/request-email-change"
              ? body.newEmail
              : undefined;
        if (email && typeof codeTo === "string" && !(await takeCodeAllowance(db, codeTo))) {
          throw new APIError("TOO_MANY_REQUESTS", {
            code: "TOO_MANY_CODES",
            message:
              "That address has had a lot of codes in the last hour. Wait a while, then try again.",
          });
        }
        // A new account's names, and changes to them, follow the app's rules. Whether a handle is
        // free isn't checked here: on sign-in, that would tie the handle to the email address
        // before the code proved who's asking. A taken one is swapped for another (handles.ts).
        if (ctx.path === "/sign-in/email-otp" || ctx.path === "/update-user") {
          const renaming = ctx.path === "/update-user" || body.name !== "";
          if (typeof body.name === "string" && renaming) {
            const problem = displayNameProblem(body.name);
            if (problem)
              throw new APIError("BAD_REQUEST", { code: "INVALID_NAME", message: problem });
            body.name = tidyDisplayName(body.name);
          }
          if (typeof body.username === "string") {
            const problem = handleProblem(body.username);
            if (problem) {
              throw new APIError("BAD_REQUEST", { code: "INVALID_HANDLE", message: problem });
            }
          }
        }
      }),
      after: createAuthMiddleware((ctx) => {
        const unsent = ctx.request && unsentCodes.get(ctx.request);
        return unsent ? Promise.reject(unsent) : Promise.resolve();
      }),
    },
    databaseHooks: {
      user: {
        ...(adoptPlayerId
          ? { create: { after: (user) => adoptPlayer(db, adoptPlayerId, user) } }
          : {}),
        update: {
          after: async (user, context) => {
            await syncCallsign(db, user);
            // The old address hears about a change of email, in case its owner didn't make it.
            const oldEmail = context?.context.session?.user.email;
            if (
              email &&
              context?.path === "/email-otp/change-email" &&
              oldEmail &&
              oldEmail !== user.email
            ) {
              await later(
                email.mailer.send(
                  emailChangedEmail({ to: oldEmail, newEmail: user.email, site: baseURL }),
                ),
              );
            }
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Sign-in by emailed code, and its bot check when there's a key for one. */
function emailPlugins(db: Database, site: string, { mailer, turnstileSecretKey }: EmailSignIn) {
  const codes = emailOTP({
    otpLength: 6,
    expiresIn: CODE_MINUTES * 60,
    allowedAttempts: 5,
    // A copy of the database holds no code anyone could use.
    storeOTP: "hashed",
    // A new address needs a code sent to the current one first, then one sent to itself.
    changeEmail: { enabled: true, verifyCurrentEmail: true },
    // Sent before the request answers, so a failure shows as an error instead of a code that
    // never comes. Codes for signing in go to every address, account or not, so the wait doesn't
    // give away which addresses have one.
    sendVerificationOTP: async ({ email: to, otp, type }, ctx) => {
      try {
        await mailer.send(codeEmail({ to, code: otp, purpose: type, site }));
      } catch (error) {
        console.error("Couldn't send a code:", error);
        if (ctx?.request) {
          unsentCodes.set(
            ctx.request,
            new APIError("SERVICE_UNAVAILABLE", {
              code: "CODE_NOT_SENT",
              message: "The code couldn't be sent. Try again in a minute.",
            }),
          );
        }
      }
    },
  });
  if (!turnstileSecretKey) return [codes];
  return [
    codes,
    captcha({
      provider: "cloudflare-turnstile",
      secretKey: turnstileSecretKey,
      endpoints: ["/email-otp/send-verification-otp"],
    }),
  ];
}

/**
 * Counts a code sent to an address, and says whether it's within the hour's allowance. Kept in
 * the rate limit table under a hash of the address, where `last_request` holds when the hour began.
 */
async function takeCodeAllowance(db: Database, email: string): Promise<boolean> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(email.trim().toLowerCase()),
  );
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0"));
  const key = `email-code:${hash.join("")}`;
  const now = Date.now();
  const hourAgo = now - 60 * 60 * 1000;
  const [row] = await db
    .insert(rateLimits)
    .values({ id: crypto.randomUUID(), key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.lastRequest} < ${hourAgo} then 1 else ${rateLimits.count} + 1 end`,
        lastRequest: sql`case when ${rateLimits.lastRequest} < ${hourAgo} then ${now} else ${rateLimits.lastRequest} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? 0) <= CODES_PER_ADDRESS_PER_HOUR;
}

/** A new display name shows on the service record and in greetings too. */
async function syncCallsign(db: Database, user: { id: string; name: string }) {
  if (!user.name) return;
  await db
    .update(players)
    .set({ callsign: user.name })
    .where(and(eq(players.id, user.id), ne(players.callsign, user.name)));
}

/** The providers players can sign in with on this server. */
export function signInProviders(auth: Auth): SignInProvider[] {
  const configured = auth.options.socialProviders;
  return SIGN_IN_PROVIDERS.filter((provider) => configured[provider] !== undefined);
}

/** Whether this server sends codes by email, to sign in or create an account with. */
export function offersEmailSignIn(auth: Auth): boolean {
  return auth.options.plugins.some((plugin) => plugin.id === "email-otp");
}

/**
 * Gives the player from before accounts, which the migration made a guest with no way to sign in,
 * to a newly created user. It only happens once: that guest is deleted afterwards.
 */
async function adoptPlayer(db: Database, playerId: string, user: { id: string; name: string }) {
  const [orphan] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.id, playerId), eq(users.isAnonymous, true)));
  if (!orphan || orphan.id === user.id) return;
  if ((await transferPlayer(db, playerId, user)) === "kept") return;
  await db.delete(users).where(eq(users.id, playerId));
  console.log(`Gave the progress from before accounts to the new user "${user.name}".`);
}

/**
 * The signed-in player, from the request's session cookie, and any cookies to send back: Better
 * Auth refreshes the session as it's used, and clears the cookie of one that has ended. Accounts
 * from before handles say they need one.
 */
export async function readSession(
  auth: Auth,
  headers: Headers,
): Promise<{ player: Player | null; needsHandle: boolean; cookies: string[] }> {
  const result = await auth.api.getSession({ headers, returnHeaders: true });
  const user = result.response?.user;
  return {
    player: user ? { id: user.id, callsign: user.name || user.displayUsername || "Player" } : null,
    needsHandle: Boolean(user && !user.isAnonymous && !user.username),
    cookies: result.headers.getSetCookie(),
  };
}
