/**
 * Adds the approved modules to the AI Training Programme, if it has no modules yet. No lessons are created.
 *
 *   npm run course:modules              shows what would change; writes nothing
 *   npm run course:modules -- --apply   adds the modules
 */
import { config } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { COURSE_MODULES } from "../src/content/course-structure";
import { createApprovedModules } from "../src/features/portal/content";
import { sslFor } from "../src/lib/db-ssl";

config({ path: [".env.local", ".env"], quiet: true });

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, ssl: sslFor(url) }), transactionOptions: { maxWait: 15_000, timeout: 30_000 } });
  try {
    const course = await db.programme.findUniqueOrThrow({ where: { slug: "ai-training-programme" }, select: { id: true, title: true, _count: { select: { modules: true } } } });
    console.log(`${new URL(url).hostname}: ${course.title} has ${course._count.modules} modules.`);
    if (!process.argv.includes("--apply")) return console.log(`Would add:\n${COURSE_MODULES.map((m, i) => `  ${i + 1}. ${m}`).join("\n")}\nNothing was changed. Add --apply to publish.`);
    const result = await createApprovedModules(db, { id: "course-modules", email: "course modules script" }, course.id);
    if (!result.ok) throw new Error(result.error);
    console.log(`Added ${COURSE_MODULES.length} modules.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
