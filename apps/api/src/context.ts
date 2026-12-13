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
  /** Null when nobody is signed in. */
  player: Player | null;
  /** The caller's IANA time zone, from the X-Timezone header, for "once a day" rules. UTC if absent. */
  timeZone: string;
  /** The moment the request is handled. Comes from the app's clock so tests can control it. */
  now: Date;
}

export type AppEnv = {
  /** Runtime bindings. Only the Worker has any, and it validates them itself. */
  Bindings: object;
  Variables: AppVariables;
};
