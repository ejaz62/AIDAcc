/**
 * Brings the published knowledge sections, FAQ answers and programme entry in line with this repository.
 *
 *   npm run policies:publish              shows what would change; writes nothing
 *   npm run policies:publish -- --apply   saves a backup file, then updates
 *
 * Nothing is deleted. Knowledge sections keep their earlier versions in Admin → Knowledge base.
 * Earlier FAQ answers and programme details are written to a backup file before anything changes.
 */
import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { PROGRAMME_FACTS } from "../src/content/programme-facts";
import { sslFor } from "../src/lib/db-ssl";
import { parseKnowledgeFile } from "../src/features/knowledge/knowledge";
import { applyPolicyPlan, planPolicies } from "../src/features/knowledge/publish-policies";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  const apply = process.argv.includes("--apply");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: url, ssl: sslFor(url) }),
    transactionOptions: { maxWait: 15_000, timeout: 30_000 },
  });
  try {
    const dir = path.resolve("knowledge/aida");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => parseKnowledgeFile(fs.readFileSync(path.join(dir, f), "utf8")));
    const plan = await planPolicies(db, files, PROGRAMME_FACTS);
    console.log(`Database: ${new URL(url).hostname}`);
    console.log(`Knowledge sections to update: ${plan.sections.map((s) => s.key).join(", ") || "none"}`);
    console.log(`FAQ answers to update: ${plan.faqUpdates.length}`);
    for (const f of plan.faqUpdates) console.log(`  ~ ${f.question}`);
    console.log(`FAQ entries to add: ${plan.faqNew.length}`);
    for (const f of plan.faqNew) console.log(`  + ${f.question}`);
    console.log(`Programme entry to update: ${plan.programme ? "yes" : "no"}`);
    if (plan.leftovers.length) console.log(`\nStill mention earlier facts; please review by hand in Admin:\n${plan.leftovers.map((l) => `  ! ${l}`).join("\n")}`);
    if (!apply) return console.log("\nNothing was changed. Add --apply to publish.");

    const backup = path.resolve("..", "AIDA-Backups", `policies-before-${new URL(url).hostname}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    fs.mkdirSync(path.dirname(backup), { recursive: true });
    fs.writeFileSync(backup, JSON.stringify(plan.before, null, 2));
    console.log(`\nEarlier text saved to ${backup}`);
    await applyPolicyPlan(db, plan);
    console.log("Published.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
