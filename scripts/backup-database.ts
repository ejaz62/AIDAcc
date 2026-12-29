/**
 * Saves a full copy of the database and proves that it can be restored.
 *
 *   npm run db:backup                          the database in .env.local
 *   npm run supabase -- npm run db:backup      the live database
 *
 * Only reads from the database, in one read-only transaction. The copy is then restored into a temporary
 * in-memory database and every table is compared. To restore for real, run the .sql file inside the .gz on an
 * EMPTY PostgreSQL 17+ database. The file holds personal data and password hashes: keep it private.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { PGlite } from "@electric-sql/pglite";
import { config } from "dotenv";
import { Client } from "pg";
import { sslFor } from "../src/lib/db-ssl";

config({ path: [".env.local", ".env"], quiet: true });

type Rows = Record<string, string>[];
type Fingerprint = Record<string, { n: number; h: string }>;
const SETTINGS = "SET LOCAL timezone='UTC'; SET LOCAL datestyle='ISO, YMD'; SET LOCAL extra_float_digits=1; SET LOCAL bytea_output='hex'; SET LOCAL search_path=public;";
const q = (name: string) => `"${name.replaceAll('"', '""')}"`;

async function fingerprint(run: (sql: string) => Promise<unknown[]>, tables: string[]): Promise<Fingerprint> {
  const out: Fingerprint = {};
  for (const t of tables) {
    const [row] = (await run(`select count(*)::int n, coalesce(md5(string_agg(md5(x::text), '' order by md5(x::text))), 'empty') h from ${q(t)} x`)) as { n: number; h: string }[];
    out[t] = row!;
  }
  return out;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const host = new URL(url).hostname;
  const client = new Client({ connectionString: url, ssl: sslFor(url) });
  await client.connect();
  let sql = "";
  let before: Fingerprint;
  try {
    const run = async (text: string) => (await client.query(text)).rows as Rows;
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await client.query(SETTINGS);
    const tables = (await run("select tablename t from pg_tables where schemaname='public' order by 1")).map((r) => r.t!);
    const links = await run("select conrelid::regclass::text a, confrelid::regclass::text b from pg_constraint where contype='f' and connamespace='public'::regnamespace and conrelid <> confrelid");
    const bare = (s: string) => s.replaceAll('"', "");
    const order: string[] = [];
    while (order.length < tables.length) {
      const next = tables.filter((t) => !order.includes(t) && links.every((l) => bare(l.a!) !== t || order.includes(bare(l.b!))));
      if (!next.length) throw new Error("Tables refer to each other in a circle; the backup cannot be ordered.");
      order.push(...next);
    }

    const applied = (await run("select migration_name m from _prisma_migrations where finished_at is not null and rolled_back_at is null order by migration_name")).map((r) => r.m!);
    sql = `-- AIDA database backup of ${host}\n-- Restore into an EMPTY PostgreSQL 17+ database only.\nBEGIN;\n${SETTINGS}\n`;
    sql += `CREATE TABLE "_prisma_migrations" ("id" VARCHAR(36) PRIMARY KEY NOT NULL,"checksum" VARCHAR(64) NOT NULL,"finished_at" TIMESTAMPTZ,"migration_name" VARCHAR(255) NOT NULL,"logs" TEXT,"rolled_back_at" TIMESTAMPTZ,"started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),"applied_steps_count" INTEGER NOT NULL DEFAULT 0);\n`;
    for (const m of applied) sql += `-- structure: ${m}\n${fs.readFileSync(path.join("prisma/migrations", m, "migration.sql"), "utf8")}\n`;
    for (const t of order) {
      const cols = (await run(`select column_name c from information_schema.columns where table_schema='public' and table_name='${t}' order by ordinal_position`)).map((r) => r.c!);
      const rows = await run(`select ${cols.map((c) => `quote_nullable(${q(c)}::text)`).join(" || ',' || ")} v from ${q(t)}`);
      sql += `-- data: ${t} (${rows.length})\n`;
      if (!rows.length) continue;
      sql += `ALTER TABLE ${q(t)} DISABLE TRIGGER USER;\n`;
      for (const r of rows) sql += `INSERT INTO ${q(t)} (${cols.map(q).join(",")}) VALUES (${r.v});\n`;
      sql += `ALTER TABLE ${q(t)} ENABLE TRIGGER USER;\n`;
    }
    sql += "COMMIT;\n";
    before = await fingerprint(run, order);
    await client.query("ROLLBACK");
  } finally {
    await client.end();
  }

  const dir = path.resolve("..", "AIDA-Backups");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `aida-${host}-${new Date().toISOString().replace(/[:.]/g, "-")}.sql.gz`);
  fs.writeFileSync(file, gzipSync(sql), { flag: "wx" });

  const saved = fs.readFileSync(file);
  const copy = new PGlite();
  await copy.exec(gunzipSync(saved).toString("utf8"));
  await copy.exec(SETTINGS.replaceAll("SET LOCAL", "SET"));
  const after = await fingerprint(async (text) => (await copy.query(text)).rows, Object.keys(before));
  await copy.close();
  const wrong = Object.keys(before).filter((t) => before[t]!.n !== after[t]!.n || before[t]!.h !== after[t]!.h);
  if (wrong.length) throw new Error(`The backup did NOT restore correctly (${wrong.join(", ")}). Do not rely on ${file}.`);
  fs.writeFileSync(file.replace(".sql.gz", ".check.json"), JSON.stringify({ sha256: createHash("sha256").update(saved).digest("hex"), tables: before }, null, 1), { flag: "wx" });
  const total = Object.values(before).reduce((sum, t) => sum + t.n, 0);
  console.log(`Saved ${file}\nChecked by restoring it: ${Object.keys(before).length} tables and ${total} rows all match.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
