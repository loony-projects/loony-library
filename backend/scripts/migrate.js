import { pool } from "../src/db.js";
import fs from "node:fs/promises";
// Creates the whole schema (migrations/schema.sql) on an empty database and
// records it in app_migrations. A database that has it is left alone.
const SCHEMA = "schema.sql";

// schema.sql replaced these three migrations, and creates exactly what they
// produced. A database that applied all three already has the schema, so it's
// recorded there instead of being run.
const REPLACED = [
  "001-schema.sql",
  "002-import-reports.sql",
  "003-sign-in-with-loony.sql",
];

// A problem with the database's state, reported as one readable line.
class MigrationError extends Error {}

const db = await pool.connect();
try {
  await db.query("select pg_advisory_lock(839412)");
  await db.query(
    "create table if not exists app_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const { rows } = await db.query("select name from app_migrations");
  const applied = new Set(rows.map((r) => r.name));
  const {
    rows: [{ exists: hasBooks }],
  } = await db.query("select to_regclass('books') is not null as exists");
  const missing = REPLACED.filter((name) => !applied.has(name));

  if (applied.has(SCHEMA)) {
    console.log("Database is up to date");
  } else if (!missing.length) {
    await db.query("insert into app_migrations(name) values ($1)", [SCHEMA]);
    console.log(`Recorded ${SCHEMA} as applied (this database has the migrations it replaced)`);
  } else if (applied.size || hasBooks) {
    throw new MigrationError(
      `This database has an older schema (not applied: ${missing.join(", ")}). ` +
        `Run the previous version of the backend's migrations on it first, or recreate the database.`,
    );
  } else {
    const sql = await fs.readFile(new URL(`../migrations/${SCHEMA}`, import.meta.url), "utf8");
    try {
      await db.query("begin");
      await db.query(sql);
      await db.query("insert into app_migrations(name) values ($1)", [SCHEMA]);
      await db.query("commit");
    } catch (e) {
      await db.query("rollback");
      throw e;
    }
    console.log(`Applied ${SCHEMA}`);
  }
} catch (e) {
  if (!(e instanceof MigrationError)) throw e;
  console.error(`Error: ${e.message}`);
  process.exitCode = 1;
} finally {
  await db.query("select pg_advisory_unlock(839412)");
  db.release();
  await pool.end();
}
