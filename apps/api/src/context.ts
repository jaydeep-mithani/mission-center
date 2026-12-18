import type { Auth } from "./auth";
import type { CatalogProvider } from "./catalog/provider";
import type { Database } from "./db";

export interface Player {
  id: string;
  callsign: string;
}

/** What every API request can read from its context. */
export interface AppVariables {
  db: Database;
  catalog: CatalogProvider;
  /**
   * Sign-in, which serves /api/auth/* and finds the signed-in player. Made on first use, since
   * most catalog requests never need it.
   */
  auth: () => Auth;
  /** The public key for the email form's bot check (Cloudflare Turnstile). Null without one. */
  turnstileSiteKey: string | null;
  /** The signed-in player, read by the /api/me routes. Null when nobody is signed in. */
  player: Player | null;
  /** The caller's IANA time zone, from the X-Timezone header, for "once a day" rules. UTC if absent. */
  timeZone: string;
  /** The moment the request is handled. Comes from the app's clock so tests can control it. */
  now: Date;
  /**
   * Keeps work going after the response is sent, like refreshing saved games, without holding the
   * response up. Its failures are logged, since the caller already has its answer.
   */
  background: (task: Promise<unknown>) => void;
}

export type AppEnv = {
  /** Runtime bindings. Only the Worker has any, and it validates them itself. */
  Bindings: object;
  Variables: AppVariables;
};
