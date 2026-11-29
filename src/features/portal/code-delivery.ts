import type { PrismaClient } from "@/generated/prisma/client";
import { AUDIT_ACTIONS, writeAudit } from "@/features/admin/audit";
import type { AdminUser } from "@/features/admin/authorize";
import { MAX_ATTEMPTS } from "@/features/email/outbox";
import { activationCodeEmail } from "@/features/email/templates";
import type { EmailTransport } from "@/features/email/transport";
import { issueActivationCode, setPaymentVerification } from "./access";

type Actor = Pick<AdminUser, "id" | "email">;

export type EmailOutcome = "SENT" | "PREVIEW" | "FAILED";

export type DeliveryResult =
  | { ok: true; code: string; expiresAt: Date; email: string; emailStatus: EmailOutcome; emailError?: string }
  | { ok: false; error: string };

interface Deps {
  secret: string;
  transport: EmailTransport;
  siteUrl: URL;
  now?: Date;
}

/** "AIDA-7KQ2-…-9XTB" style: enough for staff to recognise it, useless to anyone else. */
export function maskCode(code: string) {
  const parts = code.split("-");
  return parts.map((part, i) => (i === 0 || i === parts.length - 1 ? part : "••••")).join("-");
}

/**
 * Generates a new single-use code for a verified payment and emails it straight to the
 * student's Gmail address. The code itself is never stored: the database keeps its hash,
 * and the email log keeps a copy with the code masked. If sending fails, the code is
 * returned so staff can pass it on by hand (it is shown to them once).
 */
export async function issueAndSendCode(db: PrismaClient, actor: Actor, paymentId: string, deps: Deps): Promise<DeliveryResult> {
  const now = deps.now ?? new Date();
  const issued = await issueActivationCode(db, actor, paymentId, deps.secret, now);
  if (!issued.ok) return issued;

  const payment = await db.paymentRecord.findUniqueOrThrow({
    where: { id: paymentId },
    select: { studentName: true, email: true, programme: { select: { title: true } } },
  });
  const rendered = activationCodeEmail({
    studentName: payment.studentName,
    courseTitle: payment.programme.title,
    code: issued.code,
    portalUrl: new URL("/portal", deps.siteUrl).toString(),
    validUntil: issued.expiresAt.toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "Asia/Karachi" }),
  });

  let emailStatus: EmailOutcome;
  let emailError: string | undefined;
  let providerId: string | undefined;
  try {
    ({ providerId } = await deps.transport.send({ to: payment.email, ...rendered }));
    emailStatus = deps.transport.delivers ? "SENT" : "PREVIEW";
  } catch (err) {
    emailStatus = "FAILED";
    emailError = (err instanceof Error ? err.message : "Unknown error").slice(0, 500);
  }

  const masked = maskCode(issued.code);
  const log = await db.emailMessage.create({
    data: {
      kind: "activation_code",
      to: payment.email,
      subject: rendered.subject,
      html: rendered.html.replaceAll(issued.code, masked),
      text: rendered.text.replaceAll(issued.code, masked),
      status: emailStatus,
      provider: deps.transport.name,
      providerId: providerId?.slice(0, 100),
      // Never retried from the outbox: the stored copy no longer holds the real code.
      attempts: emailStatus === "FAILED" ? MAX_ATTEMPTS : 1,
      lastError: emailError ?? null,
      sentAt: emailStatus === "SENT" ? now : null,
    },
    select: { id: true },
  });
  await writeAudit(db, actor, AUDIT_ACTIONS.codeEmailed, { type: "activation_code", id: issued.codeId }, { result: emailStatus, emailId: log.id });

  return { ok: true, code: issued.code, expiresAt: issued.expiresAt, email: payment.email, emailStatus, emailError };
}

/** Marks a payment as received, then immediately generates and emails the student's code. */
export async function verifyAndSendCode(db: PrismaClient, actor: Actor, paymentId: string, deps: Deps): Promise<DeliveryResult> {
  const verified = await setPaymentVerification(db, actor, paymentId, "VERIFIED", deps.now);
  if (!verified.ok) return verified;
  return issueAndSendCode(db, actor, paymentId, deps);
}
