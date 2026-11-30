import { connection } from "next/server";
import { getDb } from "@/lib/db";
import { getAdminUser } from "@/features/admin/session";
import { leadFinderConfig } from "@/features/leads/lead-finder";
import { runStaffLeadSearch } from "@/features/leads/service";

/** A Google Maps search on Apify takes about 30–90 seconds. */
export const maxDuration = 150;

/** Rejects cross-site requests: only AIDA's own admin pages may start a search. */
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
  const actor = await getAdminUser();
  if (!actor) return Response.json({ ok: false, error: "Please sign in again." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as unknown;
  const result = await runStaffLeadSearch(getDb(), actor, body, leadFinderConfig());
  return Response.json(result, { headers: { "Cache-Control": "no-store" } });
}
