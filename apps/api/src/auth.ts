import { SIGN_IN_PROVIDERS, type SignInProvider } from "@mission-complete/core";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { anonymous } from "better-auth/plugins/anonymous";
import { and, eq } from "drizzle-orm";
import type { Player } from "./context";
import type { Database } from "./db";
import { accounts, rateLimits, sessions, users, verifications } from "./db/schema";
import { transferPlayer } from "./services/players";

/** What guests are called until they sign in. */
export const GUEST_NAME = "Guest";

export interface ProviderKeys {
  clientId: string;
  clientSecret: string;
}

export type ProviderKeysByName = Partial<Record<SignInProvider, ProviderKeys>>;

export interface AuthConfig {
  db: Database;
  /** The site's address, such as http://localhost:5173. Providers send players back to it. */
  baseURL: string;
  /** Signs the session cookies: 32 random characters or more. */
  secret: string;
  /** Keys for the sign-in providers that are set up. Guests don't need any. */
  providers: ProviderKeysByName;
  /** Other addresses the site is opened from, such as http://127.0.0.1:5173 locally. */
  trustedOrigins?: string[];
  /**
   * Limits sign-in attempts per visitor, counted in the database so every Worker instance sees
   * the same numbers. Names the header that carries the visitor's IP address.
   */
  rateLimit?: { ipHeader: string };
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
 * Sign-in for Mission Complete, with Better Auth: guests, plus Google, Discord and Twitch for the
 * providers that have keys. Serves /api/auth/*.
 */
export function createAuth({
  db,
  baseURL,
  secret,
  providers,
  trustedOrigins,
  rateLimit,
  adoptPlayerId,
}: AuthConfig) {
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
    plugins: [
      anonymous({
        generateName: () => GUEST_NAME,
        // Moves the guest's progress to the account, unless it has its own. The guest is deleted
        // straight after this, either way.
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          await transferPlayer(db, anonymousUser.user.id, newUser.user);
        },
      }),
    ],
    ...(adoptPlayerId
      ? {
          databaseHooks: {
            user: {
              create: { after: (user) => adoptPlayer(db, adoptPlayerId, user) },
            },
          },
        }
      : {}),
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** The providers players can sign in with on this server. */
export function signInProviders(auth: Auth): SignInProvider[] {
  const configured = auth.options.socialProviders;
  return SIGN_IN_PROVIDERS.filter((provider) => configured[provider] !== undefined);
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
 * Auth refreshes the session as it's used, and clears the cookie of one that has ended.
 */
export async function readSession(
  auth: Auth,
  headers: Headers,
): Promise<{ player: Player | null; cookies: string[] }> {
  const result = await auth.api.getSession({ headers, returnHeaders: true });
  const session = result.response;
  return {
    player: session ? { id: session.user.id, callsign: session.user.name } : null,
    cookies: result.headers.getSetCookie(),
  };
}
