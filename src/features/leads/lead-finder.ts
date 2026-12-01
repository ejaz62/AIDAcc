/**
 * Lead Finder: search Google Maps for local businesses (e.g. "salon" in
 * "Lahore") to find likely clients for website or AI-employee work.
 *
 * The search runs on Apify's "Google Maps Scraper" Actor (compass/crawler-google-places),
 * called only from AIDA's server with APIFY_TOKEN — the token never reaches the browser.
 *
 * Apify's free plan includes a small monthly allowance, so each search is capped
 * (results, cost) and counted against an overall monthly limit. Used by AIDA staff in
 * Admin → Lead Finder (students may get access later).
 *
 * Configuration (environment variables):
 *   APIFY_TOKEN                  Apify API token (required; without it the tool shows "not set up")
 *   LEAD_FINDER_MONTHLY_LIMIT    searches per calendar month (default 50)
 */

import { z } from "zod";

export const ACTOR_ID = "compass~crawler-google-places";
export const MAX_RESULTS = 20;
/**
 * Safety ceiling Apify enforces on a single search (US dollars; Apify's minimum is $0.50).
 * A normal search of 20 places costs far less (about $0.08), because maxItems caps what is charged.
 */
export const MAX_CHARGE_USD = 0.5;

export interface LeadFinderConfig {
  token: string | null;
  monthlyLimit: number;
}

function positiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function leadFinderConfig(env: Record<string, string | undefined> = process.env): LeadFinderConfig {
  return {
    token: env.APIFY_TOKEN?.trim() || null,
    monthlyLimit: positiveInt(env.LEAD_FINDER_MONTHLY_LIMIT, 50),
  };
}

const text = (label: string) =>
  z
    .string()
    .trim()
    .min(2, `Please enter the ${label}.`)
    .max(60, `The ${label} is too long.`)
    // Letters (any language), numbers, spaces and simple punctuation only.
    .regex(/^[\p{L}\p{N} .,&'()-]+$/u, `Please use only letters and numbers in the ${label}.`);

export const searchInputSchema = z.object({
  businessType: text("type of business"),
  location: text("city"),
});
export type SearchInput = z.infer<typeof searchInputSchema>;

export type WebsiteStatus = "none" | "social" | "has";

export interface Lead {
  name: string;
  category: string | null;
  address: string | null;
  phone: string | null;
  /** wa.me-ready international number (digits only), when the phone looks like a mobile/WhatsApp number. */
  whatsapp: string | null;
  website: string | null;
  websiteStatus: WebsiteStatus;
  rating: number | null;
  reviews: number | null;
  mapsUrl: string | null;
}

const SOCIAL = /(^|\.)(facebook|fb|instagram|tiktok|linktr|wa)\.(com|me|ee)$|^(m\.)?facebook\.com$/i;

/** "none" (no website), "social" (only a Facebook/Instagram/… page) or "has" (own website). */
export function websiteStatus(url: string | null | undefined): WebsiteStatus {
  if (!url) return "none";
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return SOCIAL.test(host) ? "social" : "has";
  } catch {
    return "none";
  }
}

/**
 * International digits for a WhatsApp link. Pakistani numbers written locally
 * ("0300 1234567") become 923001234567; numbers already in +country format are kept.
 */
export function toWhatsAppNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  let digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return digits.length >= 10 && digits.length <= 15 ? digits : null;
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (/^03\d{9}$/.test(digits)) digits = `92${digits.slice(1)}`;
  else return null; // a local landline or unknown format: no WhatsApp link
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

/** Turns Apify's dataset items into leads, best prospects first (no website, then social page only). */
export function toLeads(items: unknown[]): Lead[] {
  const order: Record<WebsiteStatus, number> = { none: 0, social: 1, has: 2 };
  const leads = items
    .map((raw) => {
      const it = (raw ?? {}) as Record<string, unknown>;
      const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
      const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
      const name = str(it.title);
      if (!name || it.permanentlyClosed === true || it.temporarilyClosed === true) return null;
      const phone = str(it.phone) ?? str(it.phoneUnformatted);
      const website = str(it.website);
      return {
        name,
        category: str(it.categoryName),
        address: str(it.address),
        phone,
        whatsapp: toWhatsAppNumber(phone),
        website,
        websiteStatus: websiteStatus(website),
        rating: num(it.totalScore),
        reviews: num(it.reviewsCount),
        mapsUrl: str(it.url),
      } satisfies Lead;
    })
    .filter((l): l is Lead => l !== null);
  return leads.sort((a, b) => order[a.websiteStatus] - order[b.websiteStatus] || (b.reviews ?? 0) - (a.reviews ?? 0));
}

/** Country names (and common short forms) that end a location like "Lahore, Pakistan". */
const COUNTRIES = new Set(
  [
    "pakistan", "uae", "united arab emirates", "saudi arabia", "ksa", "qatar", "oman", "kuwait", "bahrain",
    "uk", "united kingdom", "england", "usa", "united states", "canada", "australia", "austria", "germany",
    "france", "italy", "spain", "netherlands", "ireland", "turkey", "malaysia", "india", "bangladesh", "china",
  ],
);

/**
 * Apify finds the place first and works best with "City, Country". A neighbourhood
 * ("Shalimar Town, Lahore, Pakistan") is often not recognised as a location, so it is moved
 * into the search words instead — "beauty parlour Shalimar Town" in "Lahore, Pakistan" —
 * the way people search Google Maps themselves.
 */
export function buildQuery(input: SearchInput): { searchString: string; locationQuery: string } {
  const parts = input.location.split(",").map((p) => p.trim()).filter(Boolean);
  const endsWithCountry = parts.length > 1 && COUNTRIES.has(parts[parts.length - 1].toLowerCase());
  // [area, city, country] or [area, city] → the area joins the search words.
  const hasArea = parts.length >= 3 || (parts.length === 2 && !endsWithCountry);
  if (!hasArea) return { searchString: input.businessType, locationQuery: parts.join(", ") || input.location };
  const [area, ...rest] = parts;
  return { searchString: `${input.businessType} ${area}`, locationQuery: rest.join(", ") };
}

export class LeadSearchError extends Error {
  constructor(
    message: string,
    /** True when Apify refused the search before running it, so nothing was charged. */
    readonly notCharged = false,
  ) {
    super(message);
    this.name = "LeadSearchError";
  }
}

/** Runs the Google Maps search on Apify and waits for the results (about 30–90 seconds). */
export async function searchGoogleMaps(
  input: SearchInput,
  opts: { token: string; fetchImpl?: typeof fetch; timeoutSecs?: number },
): Promise<Lead[]> {
  const doFetch = opts.fetchImpl ?? fetch;
  const timeoutSecs = opts.timeoutSecs ?? 110;
  const query = buildQuery(input);
  const params = new URLSearchParams({
    timeout: String(timeoutSecs),
    maxItems: String(MAX_RESULTS),
    maxTotalChargeUsd: String(MAX_CHARGE_USD),
  });
  let res: Response;
  try {
    res = await doFetch(`https://api.apify.com/v2/acts/${ACTOR_ID}/run-sync-get-dataset-items?${params}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${opts.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        searchStringsArray: [query.searchString],
        locationQuery: query.locationQuery,
        maxCrawledPlacesPerSearch: MAX_RESULTS,
        language: "en",
      }),
      signal: AbortSignal.timeout((timeoutSecs + 15) * 1000),
    });
  } catch (err) {
    const timedOut = err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    throw new LeadSearchError(timedOut ? "The search took too long. Please try again with a more specific search." : "Could not reach the search service. Please try again.");
  }
  if (!res.ok) {
    // Apify's short explanation ({ error: { type, message } }) is kept so staff can see what went
    // wrong — never the request itself, which carries the token.
    const body = (await res.json().catch(() => null)) as { error?: { type?: string; message?: string } } | null;
    const reason = [body?.error?.type, body?.error?.message].filter(Boolean).join(": ").replace(opts.token, "[hidden]").slice(0, 300);
    if (reason) console.error(`Apify ${res.status} ${reason}`);
    if (res.status === 401 || res.status === 403) throw new LeadSearchError("The Lead Finder is not set up correctly (Apify did not accept the API token). Please check APIFY_TOKEN.", true);
    if (res.status === 402) throw new LeadSearchError("This month's free search allowance has been used up. Please try again next month.");
    if (res.status === 408) throw new LeadSearchError("The search took too long. Please try again with a more specific search.");
    // A 400 is a refusal before the run starts: nothing is charged.
    throw new LeadSearchError(`The search service had a problem (${res.status})${reason ? ` — Apify says: ${reason}` : ""}. Please try again later.`, res.status === 400);
  }
  const items = (await res.json().catch(() => null)) as unknown;
  if (!Array.isArray(items)) throw new LeadSearchError("The search service returned an unexpected answer. Please try again.");
  return toLeads(items);
}
