import { randomInt } from "node:crypto";
import { z } from "zod";
import type { BusinessLeadStatus, Prisma, PrismaClient } from "@/generated/prisma/client";
import { AUDIT_ACTIONS, writeAudit } from "@/features/admin/audit";
import type { AdminUser } from "@/features/admin/authorize";
import { answersSchema, fieldErrors, INDUSTRIES, type FieldId } from "./questions";

/** Generous, because at an event many customers may answer on one phone or one Wi-Fi. */
export const QUESTIONNAIRE_LIMITS = { perHour: 30 } as const;

const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const newQuestionnaireReference = () => `BQ-${Array.from({ length: 6 }, () => REF_ALPHABET[randomInt(REF_ALPHABET.length)]).join("")}`;

/** "Al-Noor Traders." and "al noor traders" are the same business. Works for Urdu names too. */
export const businessKey = (name: string) =>
  name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim() || name.trim().toLowerCase();

const isUniqueClash = (err: unknown) => typeof err === "object" && err !== null && "code" in err && err.code === "P2002";

export type SubmitResult =
  | { ok: true; id: string; reference: string; duplicate: boolean }
  | { ok: false; status: 400 | 429; error: string; fieldErrors?: Partial<Record<FieldId, string>> };

/**
 * Saves one questionnaire. The reference is returned only once the record is stored. The same form sent
 * twice (a double tap, or a retry after a lost connection) returns the first record.
 */
export async function submitQuestionnaire(raw: unknown, formToken: unknown, deps: { db: PrismaClient; ipHash: string; now: Date }): Promise<SubmitResult> {
  const token = z.uuid().safeParse(formToken);
  if (!token.success) return { ok: false, status: 400, error: "This form has expired. Please reload the page." };
  const parsed = answersSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, status: 400, error: "Please check the questions marked in red.", fieldErrors: fieldErrors(parsed.error, raw) };

  const { db, ipHash, now } = deps;
  const earlier = () => db.businessQuestionnaire.findUnique({ where: { formToken: token.data }, select: { id: true, reference: true } });
  const before = await earlier();
  if (before) return { ok: true, ...before, duplicate: true };

  const recent = await db.businessQuestionnaire.count({ where: { ipHash, createdAt: { gte: new Date(now.getTime() - 3600_000) } } });
  if (recent >= QUESTIONNAIRE_LIMITS.perHour) return { ok: false, status: 429, error: "Too many questionnaires were sent from this connection. Your answers are still here: please try again in an hour." };

  const businessNameKey = businessKey(parsed.data.businessName);
  const existingLead = (await db.businessQuestionnaire.count({ where: { businessNameKey } })) > 0;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const saved = await db.businessQuestionnaire.create({
        data: { ...parsed.data, reference: newQuestionnaireReference(), formToken: token.data, businessNameKey, existingLead, ipHash, createdAt: now },
        select: { id: true, reference: true },
      });
      return { ok: true, ...saved, duplicate: false };
    } catch (err) {
      if (!isUniqueClash(err)) throw err;
      // Two taps that arrived together: the other one was stored. Otherwise the reference was taken; try another.
      const twin = await earlier();
      if (twin) return { ok: true, ...twin, duplicate: true };
    }
  }
  throw new Error("Could not create a unique questionnaire reference.");
}

// --- Admin -------------------------------------------------------------------

export const LEAD_STATUSES: Array<{ value: BusinessLeadStatus; label: string }> = [
  { value: "NEW", label: "New Lead" },
  { value: "CONTACTED", label: "Contacted" },
  { value: "INTERESTED", label: "Interested" },
  { value: "NEGOTIATION", label: "Negotiation" },
  { value: "CONVERTED", label: "Converted" },
  { value: "LOST", label: "Lost" },
];
export const leadStatusSchema = z.enum(["NEW", "CONTACTED", "INTERESTED", "NEGOTIATION", "CONVERTED", "LOST"]);
export const leadStatusLabel = (s: string) => LEAD_STATUSES.find((x) => x.value === s)?.label ?? s;

/** Pakistan has one time zone and no daylight saving. */
const PKT = "+05:00";
const pktFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" });
export const formatPkt = (d: Date) => `${pktFormat.format(d)} PKT`;

export const questionnaireIdSchema = z.string().regex(/^[a-z0-9]{20,40}$/i);
const day = z.iso.date().optional().catch(undefined);
export const questionnaireFiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  industry: z.enum(INDUSTRIES).optional().catch(undefined),
  status: leadStatusSchema.optional().catch(undefined),
  lead: z.enum(["new", "existing"]).optional().catch(undefined),
  from: day,
  to: day,
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});
export type QuestionnaireFilters = z.output<typeof questionnaireFiltersSchema>;

export async function listQuestionnaires(db: PrismaClient, f: QuestionnaireFilters, pageSize = 25) {
  const key = f.q ? businessKey(f.q) : "";
  const where: Prisma.BusinessQuestionnaireWhereInput = {
    ...(f.q && { OR: [{ businessName: { contains: f.q, mode: "insensitive" } }, { businessNameKey: { contains: key } }, { contactName: { contains: f.q, mode: "insensitive" } }, { contactPhone: { contains: f.q } }, { reference: { contains: f.q, mode: "insensitive" } }] }),
    ...(f.industry && { industries: { has: f.industry } }),
    ...(f.status && { leadStatus: f.status }),
    ...(f.lead && { existingLead: f.lead === "existing" }),
    ...((f.from || f.to) && {
      createdAt: { ...(f.from && { gte: new Date(`${f.from}T00:00:00${PKT}`) }), ...(f.to && { lt: new Date(new Date(`${f.to}T00:00:00${PKT}`).getTime() + 86_400_000) }) },
    }),
  };
  const [items, total] = await Promise.all([
    db.businessQuestionnaire.findMany({ where, orderBy: { createdAt: "desc" }, skip: (f.page - 1) * pageSize, take: pageSize }),
    db.businessQuestionnaire.count({ where }),
  ]);
  return { items, total, page: f.page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export const countUnseenQuestionnaires = (db: PrismaClient) => db.businessQuestionnaire.count({ where: { seenAt: null } });

/** Opens a questionnaire for staff (marking it seen), with other submissions under the same business name. */
export async function openQuestionnaire(db: PrismaClient, id: string) {
  const item = await db.businessQuestionnaire.findUnique({ where: { id } });
  if (!item) return null;
  if (!item.seenAt) await db.businessQuestionnaire.update({ where: { id }, data: { seenAt: new Date() } });
  const sameName = await db.businessQuestionnaire.findMany({
    where: { businessNameKey: item.businessNameKey, id: { not: id } },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { id: true, reference: true, location: true, createdAt: true },
  });
  return { item, sameName };
}

export async function setLeadStatus(db: PrismaClient, actor: Pick<AdminUser, "id" | "email">, id: string, leadStatus: BusinessLeadStatus) {
  const { count } = await db.businessQuestionnaire.updateMany({ where: { id }, data: { leadStatus } });
  if (count) await writeAudit(db, actor, AUDIT_ACTIONS.businessLeadStatusChanged, { type: "business_questionnaire", id }, { status: leadStatus });
  return count === 1;
}
