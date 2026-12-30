import { connection } from "next/server";
import { getClientIpHash } from "@/lib/request";
import { getAdminUser } from "@/features/admin/session";
import { aiMode } from "@/features/assistant/ai";
import { assistantDeps } from "@/features/assistant/deps";
import { handleAssistantMessage } from "@/features/assistant/service";

/** Long enough for an AI answer plus the fallback. */
export const maxDuration = 60;

/** Rejects cross-site requests: the assistant is only for this website's own pages. */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  await connection();
  if (!sameOrigin(request)) return Response.json({ error: "Forbidden" }, { status: 403 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  try {
    const mode = aiMode();
    const useAi = mode === "on" || (mode === "staff" && (await getAdminUser()) !== null);
    const deps = await assistantDeps(useAi);
    if (!deps) return Response.json({ error: "The assistant is currently switched off." }, { status: 503 });
    const result = await handleAssistantMessage(body, { ...deps, ipHash: await getClientIpHash() });
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json(result);
  } catch (err) {
    console.error("[assistant] request failed:", err instanceof Error ? err.message : err);
    return Response.json({ error: "The assistant is temporarily unavailable. Please try again later." }, { status: 500 });
  }
}
