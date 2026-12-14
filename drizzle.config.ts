import { defineConfig } from "drizzle-kit";

// The baseline SQL in migrations/ is hand-maintained because SQLite triggers and
// COLLATE NOCASE uniqueness are outside Drizzle Kit's generator. This config keeps
// the typed schema and migration folder aligned for future `drizzle-kit generate` runs.
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/server/db/schema.ts",
  out: "./migrations",
});
