import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Each test file starts its own in-memory Postgres (PGlite) and runs the migrations.
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
});
