import { connection } from "next/server";
import { getDb } from "@/lib/db";
import { getPortalStudent } from "@/features/portal/session";
import { leadFinderConfig } from "@/features/leads/lead-finder";
import { runLeadSearch } from "@/features/leads/service";

/** A Google Maps search on Apify takes about 30–90 seconds. */
export const maxDuration = 150;

/** Rejects cross-site requests: only AIDA's own Lead Finder page may start a search. */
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
  if (!sameOrigin(request)) return Response.json({ ok: false, error: "Forbidden" }, { status: 403 });
  const user = await getPortalStudent();
  if (!user) return Response.json({ ok: false, error: "Please sign in with Google first." }, { status: 401 });
  if (!user.emailVerified) return Response.json({ ok: false, error: "Please sign in with a verified Google account." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as unknown;
  const result = await runLeadSearch(getDb(), { kind: "user", studentId: user.id }, body, leadFinderConfig());
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
