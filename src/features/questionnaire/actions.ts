"use server";

import { refresh } from "next/cache";
import { getDb } from "@/lib/db";
import { AUDIT_ACTIONS, writeAudit } from "@/features/admin/audit";
import { requireAdmin } from "@/features/admin/session";
import { askAdvisor, type AdvisorResult } from "./advisor";
import { deliverQuestionnaire } from "./delivery";
import { leadStatusSchema, questionnaireIdSchema, setLeadStatus } from "./service";
import { getWhatsAppSender } from "./whatsapp";

export type QuestionnaireActionState = { ok?: boolean; error?: string };

export async function setLeadStatusAction(id: string, _prev: QuestionnaireActionState, formData: FormData): Promise<QuestionnaireActionState> {
  const actor = await requireAdmin();
  const status = leadStatusSchema.safeParse(formData.get("status"));
  if (!questionnaireIdSchema.safeParse(id).success || !status.success) return { error: "Please choose a status." };
  if (!(await setLeadStatus(getDb(), actor, id, status.data))) return { error: "This questionnaire no longer exists." };
  refresh();
  return { ok: true };
}

export async function sendToWhatsAppAction(id: string): Promise<QuestionnaireActionState> {
  const actor = await requireAdmin();
  if (!questionnaireIdSchema.safeParse(id).success) return { error: "Invalid request." };
  const sender = getWhatsAppSender();
  if (!sender) return { error: "WhatsApp is not set up yet." };
  const db = getDb();
  const status = await deliverQuestionnaire(db, sender, id);
  if (!status) return { error: "This questionnaire no longer exists." };
  await writeAudit(db, actor, AUDIT_ACTIONS.businessLeadWhatsAppSent, { type: "business_questionnaire", id }, { status });
  refresh();
  return status === "FAILED" ? { error: "WhatsApp did not accept the message. The reason is shown above." } : { ok: true };
}

export type AdvisorState = { question?: string; result?: AdvisorResult };

/** Staff only. The reply comes from the saved answers and fixed rules. */
export async function askAdvisorAction(customerId: string | null, _prev: AdvisorState, formData: FormData): Promise<AdvisorState> {
  await requireAdmin();
  const question = String(formData.get("question") ?? "").slice(0, 500);
  if (customerId && !questionnaireIdSchema.safeParse(customerId).success) return { question, result: { ok: false, error: "Invalid request." } };
  try {
    return { question, result: await askAdvisor(getDb(), question, { customerId }) };
  } catch (err) {
    console.error("[questionnaire] advisor:", err instanceof Error ? err.message : err);
    return { question, result: { ok: false, error: "The AI Employee could not answer just now. Please try again." } };
  }
}
