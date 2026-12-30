import { after, connection } from "next/server";
import { getDb } from "@/lib/db";
import { HONEYPOT_FIELD } from "@/lib/honeypot";
import { getClientIpHash } from "@/lib/request";
import { newQuestionnaireReference, submitQuestionnaire } from "@/features/questionnaire/service";
import { deliverQuestionnaire } from "@/features/questionnaire/delivery";
import { getWhatsAppSender } from "@/features/questionnaire/whatsapp";

export const maxDuration = 30;
const MAX_BODY = 20_000;

/**
 * Receives a Business Questionnaire. The record is stored first and only then is the reference returned;
 * WhatsApp follows separately, so its failure can never lose the answers. Nothing here reads records back.
 */
export async function POST(request: Request) {
  await connection();
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== new URL(request.url).host) return Response.json({ error: "Forbidden" }, { status: 403 });
  const raw = await request.text();
  if (raw.length > MAX_BODY) return Response.json({ error: "Invalid request." }, { status: 413 });
  let body: Record<string, unknown> | null = null;
  try {
    body = JSON.parse(raw) as Record<string, unknown> | null;
  } catch {}
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid request." }, { status: 400 });
  // Only a program fills in the hidden field. It gets an ordinary answer and nothing is stored.
  if (body[HONEYPOT_FIELD]) return Response.json({ ok: true, reference: newQuestionnaireReference() });

  try {
    const db = getDb();
    const result = await submitQuestionnaire(body.answers, body.formToken, { db, ipHash: await getClientIpHash(), now: new Date() });
    if (!result.ok) return Response.json({ error: result.error, fieldErrors: result.fieldErrors }, { status: result.status });
    if (!result.duplicate) after(() => deliverQuestionnaire(db, getWhatsAppSender(), result.id).catch((err) => console.error("[questionnaire] WhatsApp failed:", err instanceof Error ? err.message : err)));
    return Response.json({ ok: true, reference: result.reference });
  } catch (err) {
    console.error("[questionnaire] not saved:", err instanceof Error ? err.message : err);
    return Response.json({ error: "AIDA could not save the answers just now. They are still on this page: please press the button again." }, { status: 500 });
  }
}
