import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Database } from ".";
import * as schema from "./schema";

export const MIGRATIONS_FOLDER = fileURLToPath(new URL("../../drizzle", import.meta.url));

/**
 * Opens PGlite, Postgres compiled to WebAssembly, with every migration applied. Local development
 * keeps it in a folder; tests keep it in memory. Node only: the Worker uses Neon.
 */
export async function openLocalDatabase(
  dataDir?: string,
): Promise<{ db: Database; close: () => Promise<void> }> {
  const client = new PGlite(dataDir);
  const db = drizzle({ client, schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return { db, close: () => client.close() };
}
