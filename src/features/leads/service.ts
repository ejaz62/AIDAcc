import type { PrismaClient } from "@/generated/prisma/client";
import type { AdminUser } from "@/features/admin/authorize";
import { computeBalance, type LeadBalance } from "./credits";
import { LeadSearchError, searchGoogleMaps, searchInputSchema, type Lead, type LeadFinderConfig } from "./lead-finder";

export type FieldName = "businessType" | "location";

export type LeadSearchResult =
  | { ok: true; leads: Lead[]; usedThisMonth: number; balance?: LeadBalance }
  | { ok: false; error: string; fieldErrors?: Partial<Record<FieldName, string>>; usedThisMonth?: number; balance?: LeadBalance; needsCredits?: boolean };

/** Searches kept back each month for AIDA staff, so students can never use up the whole allowance. */
export const STAFF_RESERVE = 10;

export function startOfMonthUtc(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** Searches run so far this calendar month (everyone shares the Apify allowance). */
export function searchesThisMonth(db: PrismaClient, now = new Date()): Promise<number> {
  return db.leadSearch.count({ where: { createdAt: { gte: startOfMonthUtc(now) } } });
}

/** A signed-in user's Lead Finder balance: free searches + purchased − used. */
export async function getLeadBalance(db: PrismaClient, studentId: string): Promise<LeadBalance> {
  const [active, granted, gifted, used] = await Promise.all([
    db.courseEntitlement.count({ where: { studentId, status: "ACTIVE" } }),
    db.leadCreditGrant.aggregate({ where: { studentId }, _sum: { searches: true } }),
    db.leadCreditGrant.aggregate({ where: { studentId, amountPkr: 0 }, _sum: { searches: true } }),
    // Searches that found businesses, plus any still running (so two quick clicks can't overspend).
    // A search that found nothing is not counted.
    db.leadSearch.count({ where: { studentId, OR: [{ status: "OK", resultCount: { gt: 0 } }, { status: "RUNNING" }] } }),
  ]);
  return computeBalance({ isStudent: active > 0, purchased: granted._sum.searches ?? 0, gifted: gifted._sum.searches ?? 0, used });
}

type Searcher = { kind: "staff"; actor: AdminUser } | { kind: "user"; studentId: string };

function validate(raw: unknown) {
  const parsed = searchInputSchema.safeParse(raw);
  if (parsed.success) return { data: parsed.data } as const;
  const fieldErrors: Partial<Record<FieldName, string>> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0];
    if ((key === "businessType" || key === "location") && !fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { fieldErrors } as const;
}

/**
 * One Lead Finder search, by AIDA staff or a signed-in user: validates the form, checks the
 * user's balance and the monthly limit, records the search, then runs it on Apify.
 * A search that returns results counts; a failed one is free for the user (it still counts
 * towards the monthly limit, as Apify may have charged for it); one Apify refused is not
 * recorded at all.
 */
export async function runLeadSearch(
  db: PrismaClient,
  who: Searcher,
  raw: unknown,
  config: LeadFinderConfig,
  deps: { search?: typeof searchGoogleMaps; now?: Date } = {},
): Promise<LeadSearchResult> {
  const now = deps.now ?? new Date();
  if (!config.token) {
    return {
      ok: false,
      error: who.kind === "staff" ? "The Lead Finder is not connected to Apify yet (APIFY_TOKEN is not set)." : "The Lead Finder isn't available right now. Please try again later.",
    };
  }

  const v = validate(raw);
  if (!v.data) return { ok: false, error: "Please check the form.", fieldErrors: v.fieldErrors };

  let balance = who.kind === "user" ? await getLeadBalance(db, who.studentId) : undefined;
  if (balance && balance.remaining <= 0) {
    return { ok: false, error: "You have used all your searches. Buy more searches to continue.", balance, needsCredits: true };
  }

  const used = await searchesThisMonth(db, now);
  const limit = who.kind === "staff" ? config.monthlyLimit : Math.max(0, config.monthlyLimit - STAFF_RESERVE);
  if (used >= limit) {
    return {
      ok: false,
      error:
        who.kind === "staff"
          ? `This month's limit of ${config.monthlyLimit} searches has been reached, to stay within Apify's free allowance. It resets on the 1st of next month.`
          : "The Lead Finder has reached this month's search limit. Please try again next month — your searches are kept for you.",
      usedThisMonth: used,
      balance,
    };
  }

  const record = await db.leadSearch.create({
    data: {
      staffEmail: who.kind === "staff" ? who.actor.email : null,
      studentId: who.kind === "user" ? who.studentId : null,
      businessType: v.data.businessType,
      location: v.data.location,
      status: "RUNNING",
      createdAt: now,
    },
  });
  const refreshBalance = async () => (who.kind === "user" ? getLeadBalance(db, who.studentId) : undefined);
  try {
    const leads = await (deps.search ?? searchGoogleMaps)(v.data, { token: config.token });
    await db.leadSearch.update({ where: { id: record.id }, data: { status: "OK", resultCount: leads.length } });
    balance = await refreshBalance();
    return { ok: true, leads, usedThisMonth: used + 1, balance };
  } catch (err) {
    // Apify refused before running (nothing charged): the search isn't recorded at all.
    if (err instanceof LeadSearchError && err.notCharged) {
      await db.leadSearch.delete({ where: { id: record.id } });
      balance = await refreshBalance();
      return { ok: false, error: who.kind === "staff" ? err.message : "The search couldn't start. Please try again later — no search was used.", usedThisMonth: used, balance };
    }
    await db.leadSearch.update({ where: { id: record.id }, data: { status: "FAILED" } });
    if (!(err instanceof LeadSearchError)) console.error("Lead Finder search failed:", err instanceof Error ? err.name : "unknown");
    const message = err instanceof LeadSearchError ? err.message : "Something went wrong with the search. Please try again later.";
    balance = await refreshBalance();
    return { ok: false, error: who.kind === "user" ? `${message} No search was used.` : message, usedThisMonth: used + 1, balance };
  }
}

/** Kept for the admin route: a staff member's search. */
export function runStaffLeadSearch(db: PrismaClient, actor: AdminUser, raw: unknown, config: LeadFinderConfig, deps: { search?: typeof searchGoogleMaps; now?: Date } = {}) {
  return runLeadSearch(db, { kind: "staff", actor }, raw, config, deps);
}

/** Staff add paid searches to a user's account, found by the Gmail address they signed in with. */
export async function grantLeadSearches(
  db: PrismaClient,
  actor: AdminUser,
  input: { email: string; searches: number; amountPkr: number; note?: string },
): Promise<{ ok: true; name: string; balance: LeadBalance } | { ok: false; error: string }> {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Please enter a valid email address." };
  if (!Number.isInteger(input.searches) || input.searches < 1 || input.searches > 100) return { ok: false, error: "Searches must be a whole number from 1 to 100." };
  if (!Number.isInteger(input.amountPkr) || input.amountPkr < 0 || input.amountPkr > 1_000_000) return { ok: false, error: "Please enter the amount paid in PKR." };
  const student = await db.student.findUnique({ where: { email }, select: { id: true, name: true } });
  if (!student) {
    return { ok: false, error: "No one has signed in to the Lead Finder with this Gmail yet. Ask them to sign in once at /lead-finder, then try again." };
  }
  await db.leadCreditGrant.create({
    data: { studentId: student.id, searches: input.searches, amountPkr: input.amountPkr, note: input.note?.trim().slice(0, 200) || null, grantedByEmail: actor.email },
  });
  return { ok: true, name: student.name, balance: await getLeadBalance(db, student.id) };
}
