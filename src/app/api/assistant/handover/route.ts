import { after, connection } from "next/server";
import { getDb } from "@/lib/db";
import { getClientIpHash } from "@/lib/request";
import { getSiteUrl } from "@/lib/site-config";
import { deliverEmail } from "@/features/email/outbox";
import { getEmailTransport } from "@/features/email/server";
import { createEnquiry } from "@/features/enquiries/enquiries";

/**
 * Ask AIDA hand-over: saves the visitor's request as a real enquiry for AIDA staff
 * (with the chat as context) and alerts staff. The reference is returned only after
 * the record has been saved.
 */
export async function POST(request: Request) {
  await connection();
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== new URL(request.url).host) return Response.json({ error: "Forbidden" }, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const conversationId = typeof body.conversationId === "string" && /^[a-z0-9]{20,40}$/i.test(body.conversationId) ? body.conversationId : null;

  try {
    const db = getDb();
    const result = await createEnquiry(
      { category: body.category, name: body.name, email: body.email, whatsapp: body.whatsapp, message: body.message },
      { db, ipHash: await getClientIpHash(), now: new Date(), siteUrl: getSiteUrl(), source: "ASSISTANT", conversationId },
    );
    if (!result.ok) return Response.json({ error: result.error, fieldErrors: result.fieldErrors }, { status: result.status });
    if (result.emailIds.length) {
      after(async () => {
        const transport = getEmailTransport();
        for (const id of result.emailIds) await deliverEmail(db, transport, id);
      });
    }
    return Response.json({ ok: true, reference: result.reference });
  } catch (err) {
    console.error("[handover] failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "Your request could not be saved. Please contact AIDA Reception directly." }, { status: 500 });
  }
}
