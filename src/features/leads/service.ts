import type { PrismaClient } from "@/generated/prisma/client";
import type { AdminUser } from "@/features/admin/authorize";
import { LeadSearchError, searchGoogleMaps, searchInputSchema, type Lead, type LeadFinderConfig } from "./lead-finder";

export type FieldName = "businessType" | "location";

export type LeadSearchResult =
  | { ok: true; leads: Lead[]; usedThisMonth: number }
  | { ok: false; error: string; fieldErrors?: Partial<Record<FieldName, string>>; usedThisMonth?: number };

export function startOfMonthUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Searches run so far this calendar month (all searchers share the Apify allowance). */
export function searchesThisMonth(db: PrismaClient, now = new Date()): Promise<number> {
  return db.leadSearch.count({ where: { createdAt: { gte: startOfMonthUtc(now) } } });
}

/**
 * A staff member's Lead Finder search: validates the form, checks the monthly limit,
 * records the search (so the limit holds even if the search fails), then runs it on Apify.
 */
export async function runStaffLeadSearch(
  db: PrismaClient,
  actor: AdminUser,
  raw: unknown,
  config: LeadFinderConfig,
  deps: { search?: typeof searchGoogleMaps; now?: Date } = {},
): Promise<LeadSearchResult> {
  const now = deps.now ?? new Date();
  if (!config.token) return { ok: false, error: "The Lead Finder is not connected to Apify yet (APIFY_TOKEN is not set)." };

  const parsed = searchInputSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Partial<Record<FieldName, string>> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if ((key === "businessType" || key === "location") && !fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Please check the form.", fieldErrors };
  }

  const used = await searchesThisMonth(db, now);
  if (used >= config.monthlyLimit) {
    return {
      ok: false,
      error: `This month's limit of ${config.monthlyLimit} searches has been reached, to stay within Apify's free allowance. It resets on the 1st of next month.`,
      usedThisMonth: used,
    };
  }

  const record = await db.leadSearch.create({
    data: { staffEmail: actor.email, businessType: parsed.data.businessType, location: parsed.data.location, status: "FAILED", createdAt: now },
  });
  try {
    const leads = await (deps.search ?? searchGoogleMaps)(parsed.data, { token: config.token });
    await db.leadSearch.update({ where: { id: record.id }, data: { status: "OK", resultCount: leads.length } });
    return { ok: true, leads, usedThisMonth: used + 1 };
  } catch (err) {
    // Apify refused before running (nothing charged): the search doesn't count towards the limit.
    if (err instanceof LeadSearchError && err.notCharged) {
      await db.leadSearch.delete({ where: { id: record.id } });
      return { ok: false, error: err.message, usedThisMonth: used };
    }
    if (!(err instanceof LeadSearchError)) console.error("Lead Finder search failed:", err instanceof Error ? err.name : "unknown");
    const message = err instanceof LeadSearchError ? err.message : "Something went wrong with the search. Please try again later.";
    return { ok: false, error: message, usedThisMonth: used + 1 };
  }
}
