// Build-time schema selector:
// - If DATABASE_URL looks like Postgres (Neon), generate the Prisma client from
//   schema.postgres.prisma.
// - Otherwise keep the local SQLite schema.
// Runs automatically before `next build` (see package.json build script).
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, ".."); // prisma/ -> project root
const main = path.join(root, "prisma", "schema.prisma");
const postgres = path.join(root, "prisma", "schema.postgres.prisma");

const url = process.env.DATABASE_URL || "";
const isPostgres = url.startsWith("postgres") || url.startsWith("postgresql");

if (isPostgres && fs.existsSync(postgres)) {
  fs.copyFileSync(postgres, main);
  console.log("[prepare-schema] DATABASE_URL is Postgres - prisma/schema.prisma switched to the Neon Postgres schema");
  // Apply the (additive) schema to Neon so new tables exist before the app
  // boots. Tolerant on purpose: if the database URL for DDL is not available
  // the build must still succeed exactly as it did before this existed.
  const { execSync } = require("child_process");
  const pushOpts = { cwd: root, stdio: "pipe", timeout: 180000 };
  try {
    execSync("npx prisma db push --skip-generate", pushOpts);
    console.log("[prepare-schema] schema pushed to the database (direct connection)");
  } catch (firstErr) {
    // The unpooled/direct URL may be missing on this environment; retry the
    // same additive push through the pooled URL, which carries plain single
    // statements just fine (the app avoids transactions for the same reason).
    try {
      execSync("npx prisma db push --skip-generate", {
        ...pushOpts,
        env: { ...process.env, DATABASE_URL_UNPOOLED: process.env.DATABASE_URL },
      });
      console.log("[prepare-schema] schema pushed to the database (pooled connection fallback)");
    } catch (secondErr) {
      console.log("[prepare-schema] schema push skipped - continuing with the existing database schema");
    }
  }
} else {
  console.log("[prepare-schema] keeping the local SQLite schema");
}
