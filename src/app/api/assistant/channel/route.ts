import { createHash } from "node:crypto";
import { connection } from "next/server";
import { getSiteUrl } from "@/lib/site-config";
import { getServerEnv } from "@/lib/env";
import { aiMode } from "@/features/assistant/ai";
import { channelAllowed, channelRequestSchema, forWhatsApp } from "@/features/assistant/channel";
import { assistantDeps } from "@/features/assistant/deps";
import { ASSISTANT_LIMITS, handleAssistantMessage } from "@/features/assistant/service";

export const maxDuration = 60;
const CONTINUE_FOR_MS = 24 * 3600_000;

/** The WhatsApp service's door to the same AI Employee as the website. Closed unless ASSISTANT_CHANNEL_KEY is set. */
export async function POST(request: Request) {
  await connection();
  if (!channelAllowed(request.headers.get("authorization"))) return Response.json({ error: "Not found" }, { status: 404 });
  const parsed = channelRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });
  try {
    const deps = await assistantDeps(aiMode() === "on");
    if (!deps) return Response.json({ error: "The assistant is currently switched off." }, { status: 503 });
    const ipHash = createHash("sha256").update(`${getServerEnv().IP_HASH_SALT}:whatsapp:${parsed.data.contact}`).digest("hex");
    const last = await deps.db.assistantConversation.findFirst({
      where: { ipHash, updatedAt: { gte: new Date(deps.now.getTime() - CONTINUE_FOR_MS) } },
      orderBy: { updatedAt: "desc" },
      select: { id: true, _count: { select: { messages: true } } },
    });
    const conversationId = last && last._count.messages < ASSISTANT_LIMITS.conversationMax ? last.id : null;
    const result = await handleAssistantMessage({ conversationId, message: parsed.data.message }, { ...deps, ipHash, channel: "whatsapp" });
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json({ reply: forWhatsApp(result.reply, result.handover?.category, result.language, getSiteUrl().origin), source: result.source, handover: result.handover?.category ?? null });
  } catch (err) {
    console.error("[assistant] channel request failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "The assistant is temporarily unavailable." }, { status: 500 });
  }
}
