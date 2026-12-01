/**
 * Lead Finder pay-as-you-go rules, shared by the public page, the Pay directly page,
 * the student search route and Admin → Lead Finder.
 *
 *  - Free searches: 2 for AIDA students (an active course); everyone else buys a pack first.
 *  - After that: AIDA_STAFF adds paid searches (a pack) once the payment is verified.
 *  - A search counts only when it found businesses (a failed, refused or empty search is free for the user).
 */

export const FREE_SEARCHES = { student: 2, visitor: 0 } as const;

export const LEAD_PACK = { searches: 5, pricePkr: 500, pricePkrLabel: "PKR 500" } as const;

export interface LeadBalance {
  isStudent: boolean;
  free: number;
  /** All searches added by AIDA staff (paid packs and free gifts). */
  purchased: number;
  /** The part of `purchased` given free (PKR 0), shown as "added by AIDA". */
  gifted: number;
  used: number;
  remaining: number;
}

export function computeBalance(input: { isStudent: boolean; purchased: number; gifted?: number; used: number }): LeadBalance {
  const free = input.isStudent ? FREE_SEARCHES.student : FREE_SEARCHES.visitor;
  return { ...input, gifted: input.gifted ?? 0, free, remaining: Math.max(0, free + input.purchased - input.used) };
}
