import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { sslFor } from "@/lib/db-ssl";
import { buildQuery, LeadSearchError, leadFinderConfig, searchGoogleMaps, toLeads, toWhatsAppNumber, websiteStatus } from "@/features/leads/lead-finder";
import { getLeadBalance, grantLeadSearches, runLeadSearch, runStaffLeadSearch, searchesThisMonth, STAFF_RESERVE } from "@/features/leads/service";
import { FREE_SEARCHES, LEAD_PACK } from "@/features/leads/credits";

const place = (over: Record<string, unknown> = {}) => ({
  title: "Glamour Salon",
  categoryName: "Beauty salon",
  address: "Gulberg, Lahore",
  phone: "0300 1234567",
  website: null,
  totalScore: 4.6,
  reviewsCount: 120,
  url: "https://www.google.com/maps/place/x",
  ...over,
});

describe("Lead Finder (no database)", () => {
  it("classifies websites", () => {
    expect(websiteStatus(null)).toBe("none");
    expect(websiteStatus("https://www.facebook.com/glamour")).toBe("social");
    expect(websiteStatus("https://instagram.com/glamour")).toBe("social");
    expect(websiteStatus("https://glamour.pk")).toBe("has");
  });

  it("turns phone numbers into WhatsApp numbers only when they can be mobiles", () => {
    expect(toWhatsAppNumber("0300 1234567")).toBe("923001234567");
    expect(toWhatsAppNumber("+92 321 7654321")).toBe("923217654321");
    expect(toWhatsAppNumber("+971 50 123 4567")).toBe("971501234567");
    expect(toWhatsAppNumber("042 35761234")).toBeNull(); // Lahore landline
    expect(toWhatsAppNumber(null)).toBeNull();
  });

  it("lists businesses without a website first and drops closed ones", () => {
    const leads = toLeads([
      place({ title: "Has Site", website: "https://site.pk", reviewsCount: 500 }),
      place({ title: "Social Only", website: "https://facebook.com/x" }),
      place({ title: "Closed", permanentlyClosed: true }),
      place({ title: "No Site" }),
      { nonsense: true },
    ]);
    expect(leads.map((l) => l.name)).toEqual(["No Site", "Social Only", "Has Site"]);
    expect(leads[0].whatsapp).toBe("923001234567");
  });

  it("calls Apify from the server with the token in a header, capped in size and cost", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify([place()]), { status: 201 }));
    const leads = await searchGoogleMaps({ businessType: "salon", location: "Lahore" }, { token: "apify_secret", fetchImpl });
    expect(leads).toHaveLength(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/v2/acts/compass~crawler-google-places/run-sync-get-dataset-items");
    expect(url).toContain("maxItems=20");
    expect(url).toContain("maxTotalChargeUsd=0.5");
    expect(url).not.toContain("apify_secret");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer apify_secret");
    expect(JSON.parse(String(init.body))).toMatchObject({ searchStringsArray: ["salon"], locationQuery: "Lahore", maxCrawledPlacesPerSearch: 20 });
  });

  it("explains Apify errors in plain words without leaking the token", async () => {
    for (const [status, text] of [[401, "not set up"], [402, "allowance"], [408, "too long"], [500, "problem"]] as const) {
      const fetchImpl = vi.fn(async () => new Response("{}", { status }));
      const err = await searchGoogleMaps({ businessType: "salon", location: "Lahore" }, { token: "apify_secret", fetchImpl }).catch((e) => e);
      expect(err).toBeInstanceOf(LeadSearchError);
      expect(err.message).toContain(text);
      expect(err.message).not.toContain("apify_secret");
    }
  });

  it("shows Apify's own reason for a rejected search, never the token", async () => {
    const body = { error: { type: "invalid-input", message: "Input is not valid: field apify_secret is wrong" } };
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(body), { status: 400 }));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const err = await searchGoogleMaps({ businessType: "salon", location: "Lahore" }, { token: "apify_secret", fetchImpl }).catch((e) => e);
    spy.mockRestore();
    expect(err.message).toContain("invalid-input: Input is not valid");
    expect(err.message).not.toContain("apify_secret");
  });

  it("reads its settings from the environment", () => {
    expect(leadFinderConfig({})).toEqual({ token: null, monthlyLimit: 50 });
    expect(leadFinderConfig({ APIFY_TOKEN: " t ", LEAD_FINDER_MONTHLY_LIMIT: "10" })).toEqual({ token: "t", monthlyLimit: 10 });
  });
});

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("Lead Finder searches (PostgreSQL)", () => {
  let db: PrismaClient;
  const tag = randomUUID().slice(0, 8);
  const actor = { id: "staff", name: "Muhammad Ejaz", email: `lf-${tag}@aida.test`, role: "admin" };
  // A fixed month far in the future so other searches never count towards these tests.
  const now = new Date(Date.UTC(2099, 4, 15));

  beforeAll(() => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url!, ssl: sslFor(url!) }) });
  });

  afterAll(async () => {
    await db.leadSearch.deleteMany({ where: { staffEmail: actor.email } });
    await db.$disconnect();
  });

  it("refuses to run before Apify is connected", async () => {
    const res = await runStaffLeadSearch(db, actor, { businessType: "salon", location: "Lahore" }, { token: null, monthlyLimit: 5 }, { now });
    expect(res).toMatchObject({ ok: false, error: expect.stringContaining("APIFY_TOKEN") });
  });

  it("validates the form without spending a search", async () => {
    const search = vi.fn();
    const res = await runStaffLeadSearch(db, actor, { businessType: "<script>", location: "" }, { token: "t", monthlyLimit: 5 }, { now, search });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(Object.keys(res.fieldErrors ?? {}).sort()).toEqual(["businessType", "location"]);
    expect(search).not.toHaveBeenCalled();
  });

  it("records each search and stops at the monthly limit", async () => {
    const config = { token: "t", monthlyLimit: 2 };
    const search = vi.fn(async () => toLeads([place()]));
    const first = await runStaffLeadSearch(db, actor, { businessType: "salon", location: "Lahore" }, config, { now, search });
    expect(first).toMatchObject({ ok: true, usedThisMonth: 1 });
    const failing = vi.fn(async () => {
      throw new LeadSearchError("The search took too long.");
    });
    const second = await runStaffLeadSearch(db, actor, { businessType: "clinic", location: "Lahore" }, config, { now, search: failing });
    expect(second).toMatchObject({ ok: false, error: "The search took too long.", usedThisMonth: 2 });
    const third = await runStaffLeadSearch(db, actor, { businessType: "gym", location: "Lahore" }, config, { now, search });
    expect(third).toMatchObject({ ok: false, error: expect.stringContaining("limit of 2") });
    expect(search).toHaveBeenCalledTimes(1);
    expect(await searchesThisMonth(db, now)).toBe(2);

    // A search Apify refused before running is not charged and does not count.
    const refused = vi.fn(async () => {
      throw new LeadSearchError("Apify says: invalid input", true);
    });
    const roomy = { token: "t", monthlyLimit: 5 };
    const fourth = await runStaffLeadSearch(db, actor, { businessType: "bakery", location: "Lahore" }, roomy, { now, search: refused });
    expect(fourth).toMatchObject({ ok: false, usedThisMonth: 2 });
    expect(await searchesThisMonth(db, now)).toBe(2);
    const rows = await db.leadSearch.findMany({ where: { staffEmail: actor.email }, orderBy: { businessType: "asc" } });
    expect(rows.map((r) => [r.businessType, r.status, r.resultCount])).toEqual([
      ["clinic", "FAILED", 0],
      ["salon", "OK", 1],
    ]);
  });
});

describe.skipIf(!url)("Lead Finder pay as you go (PostgreSQL)", () => {
  let db: PrismaClient;
  const tag = randomUUID().slice(0, 8);
  const staff = { id: "staff", name: "Muhammad Ejaz", email: `lf-staff-${tag}@aida.test`, role: "admin" };
  // Another far-future month, so these searches never meet the other tests' limits.
  const now = new Date(Date.UTC(2098, 2, 10));
  const config = { token: "t", monthlyLimit: 50 };
  const ok = vi.fn(async () => toLeads([place()]));
  let visitorId = "";
  let studentId = "";
  let programmeId = "";

  beforeAll(async () => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url!, ssl: sslFor(url!) }) });
    visitorId = (await db.student.create({ data: { id: `v-${tag}`, name: "Visitor Test", email: `visitor-${tag}@gmail.test`, emailVerified: true } })).id;
    studentId = (await db.student.create({ data: { id: `s-${tag}`, name: "Student Test", email: `student-${tag}@gmail.test`, emailVerified: true } })).id;
    programmeId = (await db.programme.create({ data: { slug: `lf-${tag}`, title: "LF test course" } })).id;
    await db.courseEntitlement.create({ data: { studentId, programmeId } });
  });

  afterAll(async () => {
    await db.leadSearch.deleteMany({ where: { studentId: { in: [visitorId, studentId] } } });
    await db.leadCreditGrant.deleteMany({ where: { studentId: { in: [visitorId, studentId] } } });
    await db.courseEntitlement.deleteMany({ where: { programmeId } });
    await db.programme.delete({ where: { id: programmeId } });
    await db.student.deleteMany({ where: { id: { in: [visitorId, studentId] } } });
    await db.$disconnect();
  });

  const search = (studentIdArg: string, fn = ok) =>
    runLeadSearch(db, { kind: "user", studentId: studentIdArg }, { businessType: "salon", location: "Lahore" }, config, { now, search: fn });

  it("gives AIDA students 2 free searches and visitors none", async () => {
    expect(FREE_SEARCHES).toEqual({ student: 2, visitor: 0 });
    expect((await getLeadBalance(db, visitorId)).remaining).toBe(0);
    expect((await getLeadBalance(db, studentId)).remaining).toBe(2);
  });

  it("uses a search only when it returns results", async () => {
    const failing = vi.fn(async () => {
      throw new LeadSearchError("The search took too long.");
    });
    const failed = await search(studentId, failing);
    expect(failed).toMatchObject({ ok: false, error: expect.stringContaining("No search was used"), balance: { remaining: 2 } });
    // A search that finds no businesses is not counted either.
    const empty = await search(studentId, vi.fn(async () => []));
    expect(empty).toMatchObject({ ok: true, leads: [], balance: { remaining: 2 } });
    const first = await search(studentId);
    expect(first).toMatchObject({ ok: true, balance: { remaining: 1, used: 1 } });
  });

  it("asks a visitor to buy searches first, without calling Apify", async () => {
    const spy = vi.fn(async () => toLeads([place()]));
    const res = await search(visitorId, spy);
    expect(res).toMatchObject({ ok: false, needsCredits: true, balance: { remaining: 0, isStudent: false } });
    expect(spy).not.toHaveBeenCalled();
  });

  it("lets staff add a paid pack by Gmail address, which the user can then use", async () => {
    const missing = await grantLeadSearches(db, staff, { email: `nobody-${tag}@gmail.test`, searches: 5, amountPkr: 500 });
    expect(missing).toMatchObject({ ok: false, error: expect.stringContaining("signed in") });
    const bad = await grantLeadSearches(db, staff, { email: `visitor-${tag}@gmail.test`, searches: 0, amountPkr: 500 });
    expect(bad.ok).toBe(false);
    const granted = await grantLeadSearches(db, staff, { email: ` VISITOR-${tag}@gmail.test `, searches: LEAD_PACK.searches, amountPkr: LEAD_PACK.pricePkr, note: "Easypaisa" });
    expect(granted).toMatchObject({ ok: true, balance: { purchased: 5, gifted: 0, remaining: 5 } });
    // A free pack (PKR 0) is counted separately, shown as "added by AIDA".
    const gift = await grantLeadSearches(db, staff, { email: `visitor-${tag}@gmail.test`, searches: 2, amountPkr: 0, note: "Prize" });
    expect(gift).toMatchObject({ ok: true, balance: { purchased: 7, gifted: 2, remaining: 7 } });
    expect(await search(visitorId)).toMatchObject({ ok: true, balance: { remaining: 6 } });
  });

  it("keeps the last searches of the month for staff", async () => {
    const tight = { token: "t", monthlyLimit: STAFF_RESERVE + 2 };
    // Already 2 searches recorded this month by this describe block's users (one failed, then OK ones).
    const used = await searchesThisMonth(db, now);
    expect(used).toBeGreaterThanOrEqual(2);
    const blocked = await runLeadSearch(db, { kind: "user", studentId }, { businessType: "gym", location: "Lahore" }, tight, { now, search: ok });
    expect(blocked).toMatchObject({ ok: false, error: expect.stringContaining("this month's search limit") });
    const staffRun = await runLeadSearch(db, { kind: "staff", actor: staff }, { businessType: "gym", location: "Lahore" }, tight, { now, search: ok });
    expect(staffRun.ok).toBe(true);
    await db.leadSearch.deleteMany({ where: { staffEmail: staff.email } });
  });
});

describe("Lead Finder locations", () => {
  it("moves a neighbourhood into the search words and keeps 'City, Country' as the location", () => {
    expect(buildQuery({ businessType: "beauty parlour", location: "Shalimar Town, Lahore, Pakistan" })).toEqual({ searchString: "beauty parlour Shalimar Town", locationQuery: "Lahore, Pakistan" });
    expect(buildQuery({ businessType: "beauty parlour", location: "Shalimar Town, Lahore" })).toEqual({ searchString: "beauty parlour Shalimar Town", locationQuery: "Lahore" });
    expect(buildQuery({ businessType: "dentist", location: "Vienna, Austria" })).toEqual({ searchString: "dentist", locationQuery: "Vienna, Austria" });
    expect(buildQuery({ businessType: "tailor", location: "Sheikhupura, Pakistan" })).toEqual({ searchString: "tailor", locationQuery: "Sheikhupura, Pakistan" });
    expect(buildQuery({ businessType: "tailor", location: "Lahore" })).toEqual({ searchString: "tailor", locationQuery: "Lahore" });
  });

  it("sends the rewritten search to Apify", async () => {
    const fetchImpl = vi.fn(async () => new Response("[]", { status: 201 }));
    await searchGoogleMaps({ businessType: "tailor", location: "Baghbanpura, Lahore, Pakistan" }, { token: "t", fetchImpl });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toMatchObject({ searchStringsArray: ["tailor Baghbanpura"], locationQuery: "Lahore, Pakistan" });
  });
});
