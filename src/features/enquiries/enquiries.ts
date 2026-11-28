import { randomInt } from "node:crypto";
import { z } from "zod";
import type { EnquiryStatus, PrismaClient } from "@/generated/prisma/client";
import { AUDIT_ACTIONS, writeAudit } from "@/features/admin/audit";
import type { AdminUser } from "@/features/admin/authorize";
import { enqueueEmail } from "@/features/email/outbox";
import { enquiryAlert } from "@/features/email/templates";

import { categoryLabel, ENQUIRY_CATEGORIES, type EnquiryCategory } from "./categories";

export { categoryLabel, ENQUIRY_CATEGORIES, type EnquiryCategory };

export const ENQUIRY_STATUSES: Array<{ value: EnquiryStatus; label: string }> = [
  { value: "NEW", label: "New" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "RESOLVED", label: "Resolved" },
  { value: "CLOSED", label: "Closed" },
];
export const SOURCE_LABELS: Record<string, string> = { ASSISTANT: "Ask AIDA chat", PORTAL: "Student Portal" };

export const ENQUIRY_LIMITS = { perHour: 5 } as const;

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);

export const enquiryInputSchema = z
  .object({
    category: z.enum(ENQUIRY_CATEGORIES.map((c) => c.value) as [EnquiryCategory, ...EnquiryCategory[]]).catch("OTHER"),
    name: z.string().trim().min(2, { error: "Please enter your name." }).max(120),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .optional()
      .transform((v) => v || null)
      .refine((v) => v === null || z.email().safeParse(v).success, { error: "Please enter a valid email address." }),
    whatsapp: optional(30).refine((v) => v === null || /^\+?[\d\s-]{7,20}$/.test(v), { error: "Please enter a valid WhatsApp number." }),
    message: z.string().trim().min(5, { error: "Please describe what you need help with." }).max(2000),
  })
  .refine((v) => v.email || v.whatsapp, { path: ["email"], error: "Please give an email address or a WhatsApp number so AIDA can reply." });
export type EnquiryInput = z.output<typeof enquiryInputSchema>;

const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export function newReference(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return `ENQ-${s}`;
}

export interface CreateEnquiryDeps {
  db: PrismaClient;
  ipHash: string;
  now: Date;
  siteUrl: URL;
  source: "ASSISTANT" | "PORTAL";
  /** For portal enquiries: the signed-in student (their verified Google email is used). */
  student?: { id: string; email: string } | null;
  /** For assistant hand-overs: the visitor's own conversation, copied as context. */
  conversationId?: string | null;
}

export type CreateEnquiryResult =
  | { ok: true; reference: string; enquiryId: string; emailIds: string[] }
  | { ok: false; status: 400 | 429; error: string; fieldErrors?: Record<string, string> };

/**
 * Creates a genuine enquiry record for staff and queues an alert email to staff who
 * receive notifications. Returns the reference only once the record is saved.
 */
export async function createEnquiry(raw: unknown, deps: CreateEnquiryDeps): Promise<CreateEnquiryResult> {
  const parsed = enquiryInputSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0] ?? "form")] ??= i.message;
    return { ok: false, status: 400, error: parsed.error.issues[0]?.message ?? "Please check the form.", fieldErrors };
  }
  const { db, now } = deps;
  const since = new Date(now.getTime() - 60 * 60 * 1000);
  if ((await db.supportEnquiry.count({ where: { ipHash: deps.ipHash, createdAt: { gte: since } } })) >= ENQUIRY_LIMITS.perHour) {
    return { ok: false, status: 429, error: "You have sent several requests recently. Please wait an hour, or contact AIDA Reception directly." };
  }

  let context: string | null = null;
  if (deps.conversationId) {
    // Only the visitor's own conversation (same hashed IP) can be attached.
    const convo = await db.assistantConversation.findFirst({
      where: { id: deps.conversationId, ipHash: deps.ipHash },
      include: { messages: { orderBy: { createdAt: "asc" }, select: { role: true, content: true } } },
    });
    if (convo) {
      context = convo.messages
        .slice(-12)
        .map((m) => `${m.role === "user" ? "Visitor" : "Ask AIDA"}: ${m.content}`)
        .join("\n\n")
        .slice(0, 8000);
    }
  }

  const data = parsed.data;
  let enquiry: { id: string; reference: string } | null = null;
  for (let attempt = 0; attempt < 5 && !enquiry; attempt++) {
    try {
      enquiry = await db.supportEnquiry.create({
        data: {
          reference: newReference(),
          category: data.category,
          source: deps.source,
          name: data.name,
          email: deps.student?.email ?? data.email,
          whatsapp: data.whatsapp,
          message: data.message,
          context,
          studentId: deps.student?.id ?? null,
          ipHash: deps.ipHash,
        },
        select: { id: true, reference: true },
      });
    } catch (err) {
      if (!(typeof err === "object" && err && "code" in err && err.code === "P2002")) throw err;
    }
  }
  if (!enquiry) throw new Error("Could not create a unique enquiry reference.");

  const staff = await db.user.findMany({ where: { disabled: false, notificationMode: { not: "NONE" } }, select: { email: true } });
  const alert = enquiryAlert({
    reference: enquiry.reference,
    name: data.name,
    categoryLabel: categoryLabel(data.category),
    sourceLabel: SOURCE_LABELS[deps.source],
    adminUrl: new URL(`/admin/enquiries/${enquiry.id}`, deps.siteUrl).toString(),
  });
  const ids: string[] = [];
  for (const s of staff) ids.push((await enqueueEmail(db, { kind: "enquiry_alert", to: s.email, email: alert })).id);
  return { ok: true, reference: enquiry.reference, enquiryId: enquiry.id, emailIds: ids };
}

// --- Admin -------------------------------------------------------------------

export const enquiryIdSchema = z.string().regex(/^[a-z0-9]{20,40}$/i);

export const enquiryFiltersSchema = z.object({
  status: z.enum(["NEW", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});

export async function listEnquiries(db: PrismaClient, filters: z.output<typeof enquiryFiltersSchema>, pageSize = 25) {
  const where = filters.status ? { status: filters.status } : {};
  const [items, total] = await Promise.all([
    db.supportEnquiry.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (filters.page - 1) * pageSize,
      take: pageSize,
      include: { assignedTo: { select: { name: true } } },
    }),
    db.supportEnquiry.count({ where }),
  ]);
  return { items, total, page: filters.page, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

export const countOpenEnquiries = (db: PrismaClient) => db.supportEnquiry.count({ where: { seenAt: null } });

/** Opens an enquiry for staff (marking it seen). */
export async function openEnquiry(db: PrismaClient, id: string) {
  const e = await db.supportEnquiry.findUnique({
    where: { id },
    include: { notes: { orderBy: { createdAt: "desc" } }, assignedTo: { select: { id: true, name: true } } },
  });
  if (e && !e.seenAt) await db.supportEnquiry.update({ where: { id }, data: { seenAt: new Date() } });
  return e;
}

export async function updateEnquiry(db: PrismaClient, actor: Pick<AdminUser, "id" | "email">, id: string, change: { status: EnquiryStatus; assignedToId: string | null }) {
  const { count } = await db.supportEnquiry.updateMany({ where: { id }, data: change });
  if (count) await writeAudit(db, actor, AUDIT_ACTIONS.enquiryUpdated, { type: "enquiry", id }, { status: change.status });
  return count === 1;
}

export async function addEnquiryNote(db: PrismaClient, actor: Pick<AdminUser, "id" | "email">, id: string, kind: "NOTE" | "RESPONSE", body: string) {
  const text = body.trim().slice(0, 2000);
  if (text.length < 2) return false;
  const e = await db.supportEnquiry.findUnique({ where: { id }, select: { id: true, status: true } });
  if (!e) return false;
  await db.$transaction([
    db.enquiryNote.create({ data: { enquiryId: id, kind, authorEmail: actor.email, body: text } }),
    ...(kind === "RESPONSE" && e.status === "NEW" ? [db.supportEnquiry.update({ where: { id }, data: { status: "IN_PROGRESS" } })] : []),
  ]);
  await writeAudit(db, actor, AUDIT_ACTIONS.enquiryNoteAdded, { type: "enquiry", id }, { kind });
  return true;
}
