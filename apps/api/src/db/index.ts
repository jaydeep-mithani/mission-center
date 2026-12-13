import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export { schema };

/**
 * Any Postgres database Drizzle can drive: Neon in production, PGlite in local development and
 * in tests. Services only use what every driver supports.
 */
export type Database = PgDatabase<PgQueryResultHKT, typeof schema>;

/** A transaction on that database. */
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export type Executor = Database | Transaction;
