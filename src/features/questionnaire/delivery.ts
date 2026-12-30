import type { Prisma, PrismaClient, WhatsAppDelivery } from "@/generated/prisma/client";
import { questionnaireIdSchema } from "./service";
import { templateValues, WhatsAppSendError, type Receipt, type WhatsAppSender } from "./whatsapp";

/*
 * Sends saved questionnaires to AIDA's WhatsApp and records what WhatsApp reports. The record itself is
 * never touched beyond its whatsapp* fields.
 */
export const WHATSAPP_MAX_ATTEMPTS = 5;
/** A send that is still running must not be started a second time. */
const IN_PROGRESS_MS = 60_000;
const RETRY_FOR_MS = 7 * 86_400_000;

const UNSENT: WhatsAppDelivery[] = ["NOT_CONFIGURED", "PENDING", "FAILED"];
export const WHATSAPP_LABELS: Record<WhatsAppDelivery, string> = {
  NOT_CONFIGURED: "WhatsApp not set up",
  PENDING: "Sending",
  SENT: "Sent, delivery not confirmed",
  DELIVERED: "Delivered",
  READ: "Read",
  FAILED: "Not delivered",
};

/** Never throws for WhatsApp's own failures; the outcome is on the record. */
export async function deliverQuestionnaire(db: PrismaClient, sender: WhatsAppSender | null, id: string, now = new Date()): Promise<WhatsAppDelivery | null> {
  const item = await db.businessQuestionnaire.findUnique({ where: { id } });
  if (!item || !UNSENT.includes(item.whatsappStatus)) return item?.whatsappStatus ?? null;
  if (!sender) {
    if (item.whatsappStatus !== "PENDING") return item.whatsappStatus;
    await db.businessQuestionnaire.updateMany({ where: { id, whatsappStatus: "PENDING" }, data: { whatsappStatus: "NOT_CONFIGURED", whatsappUpdatedAt: now } });
    return "NOT_CONFIGURED";
  }
  if (item.whatsappStatus === "PENDING" && item.whatsappUpdatedAt && now.getTime() - item.whatsappUpdatedAt.getTime() < IN_PROGRESS_MS) return "PENDING";

  // Only one caller can take this step from the attempt count it read.
  const claimed = await db.businessQuestionnaire.updateMany({
    where: { id, whatsappStatus: item.whatsappStatus, whatsappAttempts: item.whatsappAttempts },
    data: { whatsappStatus: "PENDING", whatsappAttempts: { increment: 1 }, whatsappUpdatedAt: now, whatsappError: null },
  });
  if (!claimed.count) return "PENDING";

  try {
    const messageId = await sender.send(templateValues(item), id);
    await db.businessQuestionnaire.update({ where: { id }, data: { whatsappMessageId: messageId } });
    // A delivery receipt may already have arrived; it must not be set back to "sent".
    await db.businessQuestionnaire.updateMany({ where: { id, whatsappStatus: "PENDING" }, data: { whatsappStatus: "SENT", whatsappUpdatedAt: new Date() } });
    return "SENT";
  } catch (err) {
    const reason = err instanceof WhatsAppSendError ? err.message : "Unexpected error";
    if (!(err instanceof WhatsAppSendError)) console.error("[questionnaire] WhatsApp:", err instanceof Error ? err.message : err);
    await db.businessQuestionnaire.updateMany({ where: { id, whatsappStatus: "PENDING" }, data: { whatsappStatus: "FAILED", whatsappError: reason.slice(0, 300), whatsappUpdatedAt: new Date() } });
    return "FAILED";
  }
}

/** Which earlier states each receipt may replace: receipts can arrive twice or out of order. */
const MAY_REPLACE: Record<Receipt["status"], WhatsAppDelivery[]> = {
  sent: ["PENDING"],
  delivered: ["NOT_CONFIGURED", "PENDING", "FAILED", "SENT"],
  read: ["NOT_CONFIGURED", "PENDING", "FAILED", "SENT", "DELIVERED"],
  failed: ["PENDING", "SENT"],
};
const NEW_STATUS: Record<Receipt["status"], WhatsAppDelivery> = { sent: "SENT", delivered: "DELIVERED", read: "READ", failed: "FAILED" };

export async function applyReceipts(db: PrismaClient, receipts: Receipt[], now = new Date()): Promise<number> {
  let applied = 0;
  for (const r of receipts) {
    const byId = r.callbackData && questionnaireIdSchema.safeParse(r.callbackData).success ? r.callbackData : null;
    const { count } = await db.businessQuestionnaire.updateMany({
      where: {
        // The failure of an earlier message says nothing about the one sent after it.
        ...(byId ? { id: byId, ...(r.status === "failed" && { OR: [{ whatsappMessageId: r.messageId }, { whatsappMessageId: null }] }) } : { whatsappMessageId: r.messageId }),
        whatsappStatus: { in: MAY_REPLACE[r.status] },
      },
      data: { whatsappStatus: NEW_STATUS[r.status], whatsappUpdatedAt: now, whatsappError: r.status === "failed" ? (r.error ?? "Not delivered").slice(0, 300) : null },
    });
    applied += count;
  }
  return applied;
}

/** Daily: tries again what failed in the last week. Records from before WhatsApp was set up are sent only by staff. */
export async function retryQuestionnaires(db: PrismaClient, sender: WhatsAppSender | null, now = new Date(), only: Prisma.BusinessQuestionnaireWhereInput = {}) {
  const result = { sent: 0, failed: 0 };
  if (!sender) return result;
  const due = await db.businessQuestionnaire.findMany({
    where: { ...only, whatsappStatus: { in: ["PENDING", "FAILED"] }, whatsappAttempts: { lt: WHATSAPP_MAX_ATTEMPTS }, createdAt: { gte: new Date(now.getTime() - RETRY_FOR_MS) } },
    orderBy: { createdAt: "asc" },
    take: 20,
    select: { id: true },
  });
  for (const { id } of due) {
    const status = await deliverQuestionnaire(db, sender, id, now);
    if (status === "SENT") result.sent++;
    else if (status === "FAILED") result.failed++;
  }
  return result;
}
