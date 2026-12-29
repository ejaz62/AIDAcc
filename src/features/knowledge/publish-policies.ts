import type { PrismaClient } from "@/generated/prisma/client";
import { OTHER_FAQ_ANSWERS, PROGRAMME_SLUG, type PROGRAMME_FACTS } from "@/content/programme-facts";
import { parseFaqPairs, saveSection, seedSectionsFromFiles, type KnowledgeFileSection } from "./knowledge";

/** Facts from the 10-day format, and the earlier two-weekday schedule, that must no longer appear on the website. */
export const OUTDATED_FACTS =
  /\b(10|ten)[\s-]days?\b|15,?000|SAR 200|USD 55|US\$55|1st[\s–-]+10th|11th[\s–-]+20th|21st[\s–-]+30th|8 of the 10|at least 8 days|first day's class|bank or transfer charges|Claude Pro (subscription )?is required|two (fixed )?(week)?days\b|two classes (a|per|each|every) week|دو مقررہ دن/i;

const actor = { id: "knowledge-files", name: "Knowledge files", email: "knowledge files", role: "admin" };
type Facts = typeof PROGRAMME_FACTS;

/** Works out what differs from the approved files, without writing anything. */
export async function planPolicies(db: PrismaClient, files: KnowledgeFileSection[], facts: Facts) {
  const [stored, faqs, programme, programmes] = await Promise.all([
    db.knowledgeSection.findMany(),
    db.faqEntry.findMany(),
    db.programme.findUnique({ where: { slug: PROGRAMME_SLUG } }),
    db.programme.findMany({ where: { status: "PUBLISHED" } }),
  ]);
  const sections = files.filter((f) => {
    const s = stored.find((x) => x.key === f.key);
    return s && (s.title !== f.title || s.summary !== f.summary || s.body !== f.body || s.page !== f.page || (s.summaryRoman ?? undefined) !== f.summaryRoman || (s.summaryUrdu ?? undefined) !== f.summaryUrdu);
  });

  const newSections = files.filter((f) => !stored.some((s) => s.key === f.key));

  const approved = parseFaqPairs(files.find((f) => f.key === "faq")?.body ?? "");
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const faqUpdates = [...approved, ...OTHER_FAQ_ANSWERS].flatMap((p) => faqs.filter((f) => same(f.question, p.question) && f.answer !== p.answer).map((f) => ({ id: f.id, question: f.question, answer: p.answer })));
  const faqNew = approved.filter((p) => !faqs.some((f) => same(f.question, p.question)));
  const programmeChanged = !!programme && (Object.keys(facts) as (keyof Facts)[]).some((k) => programme[k] !== facts[k]);

  const updated = new Set(faqUpdates.map((f) => f.id));
  const changedKeys = new Set(sections.map((s) => s.key));
  const leftovers = [
    ...stored.filter((s) => !changedKeys.has(s.key) && OUTDATED_FACTS.test([s.summary, s.summaryRoman, s.summaryUrdu, s.body].join("\n"))).map((s) => `Knowledge section: ${s.title}`),
    ...faqs.filter((f) => f.status === "PUBLISHED" && !updated.has(f.id) && OUTDATED_FACTS.test(`${f.question}\n${f.answer}`)).map((f) => `FAQ: ${f.question}`),
    ...programmes.filter((p) => p.slug !== PROGRAMME_SLUG && OUTDATED_FACTS.test([p.summary, p.overview, p.duration, p.studyFormat, p.entryRequirements, p.fees].join("\n"))).map((p) => `Programme: ${p.title}`),
  ];
  return {
    sections, newSections, faqUpdates, faqNew, leftovers,
    programme: programmeChanged ? facts : null,
    before: { sections: stored.filter((s) => changedKeys.has(s.key)), faqs: faqs.filter((f) => updated.has(f.id)), programme: programmeChanged ? programme : null, newQuestions: faqNew.map((p) => p.question) },
  };
}
export type PolicyPlan = Awaited<ReturnType<typeof planPolicies>>;

/** The text saved before publishing, as read back from the backup file. */
export type PolicyBackup = {
  sections: { key: string; title: string; summary: string; summaryRoman: string | null; summaryUrdu: string | null; body: string; page?: string }[];
  faqs: { id: string; answer: string }[];
  programme: Record<keyof Facts, string | null> | null;
  newQuestions: string[];
};

/** Puts the earlier text back. Nothing is deleted: questions added by the update become drafts. */
export async function restorePolicies(db: PrismaClient, backup: PolicyBackup) {
  for (const s of backup.sections) {
    await saveSection(db, actor, s.key, { title: s.title, summary: s.summary, summaryRoman: s.summaryRoman ?? undefined, summaryUrdu: s.summaryUrdu ?? undefined, body: s.body, note: "Restored from policy backup" });
    if (s.page) await db.knowledgeSection.update({ where: { key: s.key }, data: { page: s.page } });
  }
  for (const f of backup.faqs) await db.faqEntry.updateMany({ where: { id: f.id }, data: { answer: f.answer } });
  await db.faqEntry.updateMany({ where: { question: { in: backup.newQuestions } }, data: { status: "DRAFT" } });
  if (backup.programme) {
    const { title, summary, overview, audience, duration, studyFormat, entryRequirements, fees } = backup.programme;
    await db.programme.update({ where: { slug: PROGRAMME_SLUG }, data: { title: title ?? undefined, summary, overview, audience, duration, studyFormat, entryRequirements, fees } });
  }
}

/** Applies a plan. Safe to run again: a second plan is empty. */
export async function applyPolicyPlan(db: PrismaClient, plan: PolicyPlan) {
  for (const { title, summary, summaryRoman, summaryUrdu, body, key, page } of plan.sections) {
    await saveSection(db, actor, key, { title, summary, summaryRoman, summaryUrdu, body, note: "Updated from knowledge file" });
    await db.knowledgeSection.update({ where: { key }, data: { page } });
  }
  await seedSectionsFromFiles(db, plan.newSections);
  for (const f of plan.faqUpdates) await db.faqEntry.update({ where: { id: f.id }, data: { answer: f.answer } });
  const max = (await db.faqEntry.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
  for (const [i, p] of plan.faqNew.entries()) await db.faqEntry.create({ data: { ...p, status: "PUBLISHED", sortOrder: max + (i + 1) * 10 } });
  if (plan.programme) await db.programme.update({ where: { slug: PROGRAMME_SLUG }, data: plan.programme });
}
