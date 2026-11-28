import { z } from "zod";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { AUDIT_ACTIONS, writeAudit } from "@/features/admin/audit";
import type { AdminUser } from "@/features/admin/authorize";
import { canonicalEmail, CODE_VALID_DAYS, codeHint, generateActivationCode, hashCode, normalizeCode } from "./codes";

type Actor = Pick<AdminUser, "id" | "email">;

// ---------------------------------------------------------------------------
// Payments (recorded and verified manually by staff)
// ---------------------------------------------------------------------------

export const CURRENCIES = ["PKR", "SAR", "USD"] as const;
export const PAYMENT_METHODS = ["Easypaisa", "JazzCash", "Bank transfer", "Cash", "Other"] as const;

export const paymentInputSchema = z.object({
  studentName: z.string().trim().min(2, { error: "Please enter the student's name." }).max(120),
  email: z
    .string({ error: "Please enter the student's Gmail address." })
    .trim()
    .toLowerCase()
    .pipe(z.email({ error: "Please enter the student's Gmail address." }).max(254)),
  programmeId: z.string().min(1, { error: "Please choose the course." }).max(40),
  amount: z.coerce
    .number({ error: "Please enter the amount paid." })
    .positive({ error: "Please enter the amount paid." })
    .max(10_000_000),
  currency: z.enum(CURRENCIES, { error: "Please choose the currency." }),
  paidOn: z.iso.date({ error: "Please enter the payment date." }),
  method: z.enum(PAYMENT_METHODS, { error: "Please choose the payment method." }),
  reference: z.string().trim().min(2, { error: "Please enter the transaction or receipt reference." }).max(120),
  notes: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => v || null),
  verified: z.boolean().default(false),
});
export type PaymentInput = z.output<typeof paymentInputSchema>;

export async function recordPayment(db: PrismaClient, actor: Actor, input: PaymentInput, now = new Date()) {
  const programme = await db.programme.findUnique({ where: { id: input.programmeId }, select: { id: true } });
  if (!programme) return { ok: false as const, error: "That course no longer exists." };
  const payment = await db.$transaction(async (tx) => {
    const p = await tx.paymentRecord.create({
      data: {
        studentName: input.studentName,
        email: input.email,
        programmeId: input.programmeId,
        amount: new Prisma.Decimal(input.amount),
        currency: input.currency,
        paidOn: new Date(`${input.paidOn}T00:00:00Z`),
        method: input.method,
        reference: input.reference,
        notes: input.notes,
        status: input.verified ? "VERIFIED" : "PENDING",
        verifiedByEmail: input.verified ? actor.email : null,
        verifiedAt: input.verified ? now : null,
        createdByEmail: actor.email,
      },
    });
    await writeAudit(tx, actor, AUDIT_ACTIONS.paymentRecorded, { type: "payment", id: p.id }, { verified: input.verified });
    return p;
  });
  return { ok: true as const, payment };
}

export async function setPaymentVerification(db: PrismaClient, actor: Actor, paymentId: string, decision: "VERIFIED" | "REJECTED", now = new Date()) {
  return db.$transaction(async (tx) => {
    const p = await tx.paymentRecord.findUnique({ where: { id: paymentId }, include: { codes: true } });
    if (!p) return { ok: false as const, error: "This payment no longer exists." };
    if (decision === "REJECTED" && p.codes.some((c) => c.status === "REDEEMED")) {
      return { ok: false as const, error: "The student has already used a code for this payment. Revoke their course access instead." };
    }
    await tx.paymentRecord.update({
      where: { id: p.id },
      data: { status: decision, verifiedByEmail: actor.email, verifiedAt: now },
    });
    if (decision === "REJECTED") {
      // A rejected payment must not leave a usable code behind.
      await tx.activationCode.updateMany({
        where: { paymentId: p.id, status: "ISSUED" },
        data: { status: "REVOKED", revokedAt: now, revokedByEmail: actor.email },
      });
    }
    await writeAudit(tx, actor, decision === "VERIFIED" ? AUDIT_ACTIONS.paymentVerified : AUDIT_ACTIONS.paymentRejected, { type: "payment", id: p.id });
    return { ok: true as const };
  });
}

/** Corrects the Gmail address on a payment. Any unused code is revoked; a new one must be issued. */
export async function changePaymentEmail(db: PrismaClient, actor: Actor, paymentId: string, newEmail: string, now = new Date()) {
  const email = z.string().trim().toLowerCase().pipe(z.email().max(254)).safeParse(newEmail);
  if (!email.success) return { ok: false as const, error: "Please enter a valid Gmail address." };
  return db.$transaction(async (tx) => {
    const p = await tx.paymentRecord.findUnique({ where: { id: paymentId }, include: { codes: true } });
    if (!p) return { ok: false as const, error: "This payment no longer exists." };
    if (p.codes.some((c) => c.status === "REDEEMED")) {
      return {
        ok: false as const,
        error: "A code for this payment was already used. Revoke that student's access on the Students page, then record the payment again for the new address.",
      };
    }
    await tx.activationCode.updateMany({
      where: { paymentId: p.id, status: "ISSUED" },
      data: { status: "REVOKED", revokedAt: now, revokedByEmail: actor.email },
    });
    await tx.paymentRecord.update({ where: { id: p.id }, data: { email: email.data } });
    await writeAudit(tx, actor, AUDIT_ACTIONS.paymentEmailChanged, { type: "payment", id: p.id });
    return { ok: true as const };
  });
}

// ---------------------------------------------------------------------------
// Activation codes
// ---------------------------------------------------------------------------

/**
 * Generates a new single-use code for a VERIFIED payment, assigned to the payment's
 * Gmail address and course. Any earlier unused code for the payment is revoked.
 * The plain code is returned once, to show to staff; only its hash is stored.
 */
export async function issueActivationCode(db: PrismaClient, actor: Actor, paymentId: string, secret: string, now = new Date()) {
  return db.$transaction(async (tx) => {
    const p = await tx.paymentRecord.findUnique({ where: { id: paymentId }, include: { codes: true } });
    if (!p) return { ok: false as const, error: "This payment no longer exists." };
    if (p.status !== "VERIFIED") return { ok: false as const, error: "Verify the payment before generating a code." };
    if (p.codes.some((c) => c.status === "REDEEMED")) {
      return { ok: false as const, error: "The student has already used a code for this payment, so they already have access." };
    }
    await tx.activationCode.updateMany({
      where: { paymentId: p.id, status: "ISSUED" },
      data: { status: "REVOKED", revokedAt: now, revokedByEmail: actor.email },
    });
    const code = generateActivationCode();
    const normalized = normalizeCode(code)!;
    const created = await tx.activationCode.create({
      data: {
        codeHash: hashCode(normalized, secret),
        hint: codeHint(normalized),
        email: p.email,
        programmeId: p.programmeId,
        paymentId: p.id,
        issuedByEmail: actor.email,
        issuedAt: now,
        expiresAt: new Date(now.getTime() + CODE_VALID_DAYS * 24 * 60 * 60 * 1000),
      },
    });
    await writeAudit(tx, actor, AUDIT_ACTIONS.codeIssued, { type: "activation_code", id: created.id }, { paymentId: p.id });
    return { ok: true as const, code, codeId: created.id, expiresAt: created.expiresAt };
  });
}

export async function revokeActivationCode(db: PrismaClient, actor: Actor, codeId: string, now = new Date()) {
  const { count } = await db.activationCode.updateMany({
    where: { id: codeId, status: "ISSUED" },
    data: { status: "REVOKED", revokedAt: now, revokedByEmail: actor.email },
  });
  if (count === 1) await writeAudit(db, actor, AUDIT_ACTIONS.codeRevoked, { type: "activation_code", id: codeId });
  return count === 1;
}

// ---------------------------------------------------------------------------
// Redemption by a signed-in student
// ---------------------------------------------------------------------------

export const REDEEM_LIMITS = { windowMs: 15 * 60 * 1000, perStudent: 5, perIp: 10 } as const;

/** One message for every failed check, so it never reveals whether a code exists or whose it is. */
export const REDEEM_FAILED =
  "This code can't be used with this Google account. Check the code, and make sure you signed in with the Gmail address AIDA sent it to. If it still doesn't work, contact AIDA.";

export interface RedeemInput {
  student: { id: string; email: string; emailVerified: boolean };
  code: string;
  ipHash: string;
  secret: string;
  now?: Date;
}

export type RedeemResult =
  | { ok: true; programme: { id: string; slug: string; title: string } }
  | { ok: false; error: string; reason: "rate_limited" | "invalid" };

export async function redeemActivationCode(db: PrismaClient, input: RedeemInput): Promise<RedeemResult> {
  const now = input.now ?? new Date();
  const since = new Date(now.getTime() - REDEEM_LIMITS.windowMs);
  const [byStudent, byIp] = await Promise.all([
    db.redemptionAttempt.count({ where: { studentId: input.student.id, success: false, createdAt: { gte: since } } }),
    db.redemptionAttempt.count({ where: { ipHash: input.ipHash, success: false, createdAt: { gte: since } } }),
  ]);
  if (byStudent >= REDEEM_LIMITS.perStudent || byIp >= REDEEM_LIMITS.perIp) {
    return { ok: false, reason: "rate_limited", error: "Too many unsuccessful attempts. Please wait 15 minutes and try again, or contact AIDA." };
  }

  const fail = async (): Promise<RedeemResult> => {
    await db.redemptionAttempt.create({ data: { studentId: input.student.id, ipHash: input.ipHash, success: false } });
    return { ok: false, reason: "invalid", error: REDEEM_FAILED };
  };

  const normalized = normalizeCode(input.code);
  if (!normalized || !input.student.emailVerified) return fail();

  const code = await db.activationCode.findUnique({
    where: { codeHash: hashCode(normalized, input.secret) },
    include: { payment: { select: { status: true } }, programme: { select: { id: true, slug: true, title: true } } },
  });
  if (!code || code.status !== "ISSUED") return fail();
  if (code.expiresAt <= now) {
    await db.activationCode.updateMany({ where: { id: code.id, status: "ISSUED" }, data: { status: "EXPIRED" } });
    return fail();
  }
  if (code.payment.status !== "VERIFIED") return fail();
  if (canonicalEmail(code.email) !== canonicalEmail(input.student.email)) return fail();

  const granted = await db.$transaction(async (tx) => {
    // Atomic claim: only one request can move this code from ISSUED to REDEEMED.
    const claim = await tx.activationCode.updateMany({
      where: { id: code.id, status: "ISSUED" },
      data: { status: "REDEEMED", redeemedAt: now, redeemedByStudentId: input.student.id },
    });
    if (claim.count !== 1) return false;
    await tx.courseEntitlement.upsert({
      where: { studentId_programmeId: { studentId: input.student.id, programmeId: code.programmeId } },
      create: { studentId: input.student.id, programmeId: code.programmeId, codeId: code.id, grantedAt: now },
      update: { status: "ACTIVE", codeId: code.id, grantedAt: now, revokedAt: null, revokedByEmail: null, revokeReason: null },
    });
    await writeAudit(tx, { id: null, email: "student-portal" }, AUDIT_ACTIONS.codeRedeemed, { type: "activation_code", id: code.id }, { studentId: input.student.id });
    return true;
  });
  if (!granted) return fail();
  await db.redemptionAttempt.create({ data: { studentId: input.student.id, ipHash: input.ipHash, success: true } });
  return { ok: true, programme: code.programme };
}

// ---------------------------------------------------------------------------
// Entitlements (course access)
// ---------------------------------------------------------------------------

/** The course, if this student currently has access to it (active entitlement, account not disabled). */
export async function getAccessibleCourse(db: PrismaClient, studentId: string, slug: string) {
  const ent = await db.courseEntitlement.findFirst({
    where: { studentId, status: "ACTIVE", student: { disabled: false }, programme: { slug } },
    include: { programme: true },
  });
  return ent?.programme ?? null;
}

export async function hasCourseAccess(db: PrismaClient, studentId: string, programmeId: string) {
  const n = await db.courseEntitlement.count({
    where: { studentId, programmeId, status: "ACTIVE", student: { disabled: false } },
  });
  return n > 0;
}

export function listMyCourses(db: PrismaClient, studentId: string) {
  return db.courseEntitlement.findMany({
    where: { studentId },
    orderBy: { grantedAt: "desc" },
    include: {
      programme: {
        select: {
          id: true,
          slug: true,
          title: true,
          summary: true,
          duration: true,
          announcements: { orderBy: { createdAt: "desc" }, take: 3 },
          batches: { orderBy: { startsOn: "asc" } },
        },
      },
    },
  });
}

export async function revokeEntitlement(db: PrismaClient, actor: Actor, entitlementId: string, reason: string, now = new Date()) {
  const why = reason.trim().slice(0, 300);
  if (why.length < 3) return { ok: false as const, error: "Please give a short reason." };
  const { count } = await db.courseEntitlement.updateMany({
    where: { id: entitlementId, status: "ACTIVE" },
    data: { status: "REVOKED", revokedAt: now, revokedByEmail: actor.email, revokeReason: why },
  });
  if (count !== 1) return { ok: false as const, error: "This access is not active." };
  await writeAudit(db, actor, AUDIT_ACTIONS.entitlementRevoked, { type: "entitlement", id: entitlementId });
  return { ok: true as const };
}

export async function restoreEntitlement(db: PrismaClient, actor: Actor, entitlementId: string) {
  const { count } = await db.courseEntitlement.updateMany({
    where: { id: entitlementId, status: "REVOKED" },
    data: { status: "ACTIVE", revokedAt: null, revokedByEmail: null, revokeReason: null },
  });
  if (count !== 1) return { ok: false as const, error: "This access is not revoked." };
  await writeAudit(db, actor, AUDIT_ACTIONS.entitlementRestored, { type: "entitlement", id: entitlementId });
  return { ok: true as const };
}

export async function setStudentDisabled(db: PrismaClient, actor: Actor, studentId: string, disabled: boolean) {
  const s = await db.student.findUnique({ where: { id: studentId }, select: { id: true } });
  if (!s) return false;
  await db.$transaction([
    db.student.update({ where: { id: studentId }, data: { disabled } }),
    // Signing a disabled student out everywhere.
    ...(disabled ? [db.studentSession.deleteMany({ where: { userId: studentId } })] : []),
  ]);
  await writeAudit(db, actor, disabled ? AUDIT_ACTIONS.studentDisabled : AUDIT_ACTIONS.studentEnabled, { type: "student", id: studentId });
  return true;
}

// ---------------------------------------------------------------------------
// Status shown to staff
// ---------------------------------------------------------------------------

export type AccessStatus = "AWAITING_VERIFICATION" | "REJECTED" | "READY" | "ISSUED" | "REDEEMED" | "ACCESS_REVOKED" | "REVOKED" | "EXPIRED";

export const ACCESS_STATUS_LABELS: Record<AccessStatus, string> = {
  AWAITING_VERIFICATION: "Awaiting payment verification",
  REJECTED: "Payment rejected",
  READY: "Ready to issue",
  ISSUED: "Code issued",
  REDEEMED: "Redeemed · access active",
  ACCESS_REVOKED: "Access revoked",
  REVOKED: "Code revoked",
  EXPIRED: "Code expired",
};

interface PaymentLike {
  status: "PENDING" | "VERIFIED" | "REJECTED";
  codes: Array<{ status: "ISSUED" | "REDEEMED" | "REVOKED" | "EXPIRED"; issuedAt: Date; expiresAt: Date; entitlement?: { status: "ACTIVE" | "REVOKED" } | null }>;
}

/** One overall status for a payment row, from its payment and code history. */
export function accessStatus(p: PaymentLike, now = new Date()): AccessStatus {
  if (p.status === "PENDING") return "AWAITING_VERIFICATION";
  if (p.status === "REJECTED") return "REJECTED";
  const redeemed = p.codes.find((c) => c.status === "REDEEMED");
  if (redeemed) return redeemed.entitlement?.status === "REVOKED" ? "ACCESS_REVOKED" : "REDEEMED";
  const latest = [...p.codes].sort((a, b) => b.issuedAt.getTime() - a.issuedAt.getTime())[0];
  if (!latest) return "READY";
  if (latest.status === "ISSUED") return latest.expiresAt <= now ? "EXPIRED" : "ISSUED";
  return latest.status === "EXPIRED" ? "EXPIRED" : "REVOKED";
}
