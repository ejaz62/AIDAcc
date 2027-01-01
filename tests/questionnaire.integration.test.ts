import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { sslFor } from "@/lib/db-ssl";
import { askAdvisor } from "@/features/questionnaire/advisor";
import { applyReceipts, deliverQuestionnaire, retryQuestionnaires } from "@/features/questionnaire/delivery";
import { listQuestionnaires, openQuestionnaire, QUESTIONNAIRE_LIMITS, questionnaireFiltersSchema, setLeadStatus, submitQuestionnaire } from "@/features/questionnaire/service";
import { WhatsAppSendError, type WhatsAppSender } from "@/features/questionnaire/whatsapp";
import { pruneOldRecords } from "@/features/maintenance/cleanup";

const url = process.env.DATABASE_URL;

describe.skipIf(!url)("business questionnaires (PostgreSQL)", () => {
  let db: PrismaClient;
  const run = randomUUID().slice(0, 8);
  const hash = (n: string) => `bq-${run}-${n}`.padEnd(64, "0");
  const staff = { id: null as unknown as string, email: `staff-${run}@aida.test` };
  const sample = {
    businessName: `Al-Noor ${run}`,
    industries: ["Retail", "Clothing & Fashion"],
    location: "Lahore, Pakistan",
    platforms: ["Instagram", "Other"],
    platformOther: "Daraz",
    enquiryHandling: ["Personally"],
    challenges: ["Slow customer response"],
    solutions: ["WhatsApp AI Assistant", "Need advice"],
    dailyEnquiries: "31–50",
    timeframe: "Immediately",
    roles: ["Business owner"],
    contactName: "Sara Khan",
    contactPhone: "+92 300 1234567",
    contactEmail: "sara@example.test",
  };
  const submit = async (change: object = {}, token: string = randomUUID(), ip = "a", now = new Date()) => submitQuestionnaire({ ...sample, ...change }, token, { db, ipHash: hash(ip), now });
  const saved = async (change: object = {}, ip = "a") => {
    const r = await submit(change, undefined, ip);
    if (!r.ok) throw new Error(r.error);
    return r;
  };
  const record = (id: string) => db.businessQuestionnaire.findUniqueOrThrow({ where: { id } });
  const filters = (f: object) => questionnaireFiltersSchema.parse(f);
  let sent = 0;
  const working: WhatsAppSender = { send: async () => `wamid.${run}.${++sent}` };
  const broken: WhatsAppSender = { send: async () => Promise.reject(new WhatsAppSendError("WhatsApp could not be reached")) };

  beforeAll(() => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url!, max: Number(process.env.DATABASE_POOL_MAX) || undefined, ssl: sslFor(url!) }) });
  });
  afterAll(async () => {
    await db.businessQuestionnaire.deleteMany({ where: { ipHash: { startsWith: `bq-${run}-` } } });
    await db.auditLog.deleteMany({ where: { actorEmail: staff.email } });
    await db.$disconnect();
  });

  it("stores every answer, and one record however often Submit is pressed", async () => {
    const token = randomUUID();
    const results = await Promise.all([submit({}, token), submit({}, token), submit({}, token)]);
    const again = await submit({}, token);
    const references = [...results, again].map((r) => (r.ok ? r.reference : r.error));
    expect(new Set(references).size).toBe(1);
    expect(references[0]).toMatch(/^BQ-[2-9A-Z]{6}$/);
    expect(results.filter((r) => r.ok && !r.duplicate)).toHaveLength(1);
    const rows = await db.businessQuestionnaire.findMany({ where: { formToken: token } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ ...sample, leadStatus: "NEW", existingLead: false, whatsappStatus: "PENDING" });
  });

  it("refuses incomplete answers and does not store them", async () => {
    const before = await db.businessQuestionnaire.count();
    expect(await submit({ challenges: [] })).toMatchObject({ ok: false, status: 400, fieldErrors: { challenges: "Please choose at least one answer." } });
    expect(await submit({}, "not-a-token")).toMatchObject({ ok: false, status: 400 });
    expect(await db.businessQuestionnaire.count()).toBe(before);
  });

  it("limits one connection", async () => {
    await db.businessQuestionnaire.createMany({
      data: Array.from({ length: QUESTIONNAIRE_LIMITS.perHour }, (_, i) => ({ ...sample, businessNameKey: `limit ${run}`, reference: `T${run}${i}`, formToken: randomUUID(), ipHash: hash("limit") })),
    });
    expect(await submit({}, undefined, "limit")).toMatchObject({ ok: false, status: 429 });
    await db.businessQuestionnaire.deleteMany({ where: { ipHash: hash("limit") } });
  });

  it("finds records by name, industry, date, status and new or existing lead", async () => {
    const name = `Bright Dental ${run}`;
    const first = await saved({ businessName: name, industries: ["Healthcare"] });
    const second = await saved({ businessName: `bright-dental ${run}.`, industries: ["Healthcare", "Education"] });
    const ids = async (f: object) => (await listQuestionnaires(db, filters({ q: name, ...f }))).items.map((i) => i.id);
    expect(await ids({})).toEqual([second.id, first.id]);
    expect(await ids({ industry: "Education" })).toEqual([second.id]);
    expect(await ids({ lead: "new" })).toEqual([first.id]);
    expect(await ids({ lead: "existing" })).toEqual([second.id]);
    // 01:00 on 5 March in Pakistan is still 4 March in UTC.
    await db.businessQuestionnaire.update({ where: { id: first.id }, data: { createdAt: new Date("2026-03-04T20:00:00Z") } });
    expect(await ids({ from: "2026-03-05", to: "2026-03-05" })).toEqual([first.id]);
    expect(await ids({ to: "2026-03-04" })).toEqual([]);

    expect((await listQuestionnaires(db, filters({ q: "sara kh" }))).items.map((i) => i.id)).toContain(first.id);

    const opened = await openQuestionnaire(db, first.id);
    expect(opened?.sameName.map((s) => s.id)).toEqual([second.id]);
    expect((await record(first.id)).seenAt).not.toBeNull();
    expect(await setLeadStatus(db, staff, first.id, "NEGOTIATION")).toBe(true);
    expect(await ids({ status: "NEGOTIATION" })).toEqual([first.id]);
  });

  it("keeps the record when WhatsApp is missing or fails, and sends it later", async () => {
    const { id } = await saved();
    expect(await deliverQuestionnaire(db, null, id)).toBe("NOT_CONFIGURED");
    expect(await deliverQuestionnaire(db, broken, id)).toBe("FAILED");
    expect(await record(id)).toMatchObject({ ...sample, whatsappStatus: "FAILED", whatsappError: "WhatsApp could not be reached", whatsappAttempts: 1 });
    await retryQuestionnaires(db, working, new Date(), { id });
    expect(await record(id)).toMatchObject({ whatsappStatus: "SENT", whatsappError: null, whatsappAttempts: 2 });
  });

  it("sends once, and calls it delivered only after WhatsApp's receipt", async () => {
    const { id } = await saved();
    const send = vi.fn(working.send);
    await Promise.all([deliverQuestionnaire(db, { send }, id), deliverQuestionnaire(db, { send }, id)]);
    await deliverQuestionnaire(db, { send }, id);
    expect(send).toHaveBeenCalledTimes(1);
    const row = await record(id);
    expect(row.whatsappStatus).toBe("SENT");
    const receipt = (status: "sent" | "delivered" | "read" | "failed") => ({ messageId: row.whatsappMessageId!, status, callbackData: id, error: null });
    await applyReceipts(db, [receipt("read")]);
    await applyReceipts(db, [receipt("delivered"), receipt("sent"), receipt("failed")]); // late and repeated
    expect((await record(id)).whatsappStatus).toBe("READ");
    expect(await applyReceipts(db, [{ ...receipt("read"), callbackData: null, messageId: "wamid.unknown" }])).toBe(0);
  });

  it("a receipt that overtakes the send reply is not lost", async () => {
    const { id } = await saved();
    const messageId = `wamid.fast.${run}`;
    const fast: WhatsAppSender = {
      send: async () => {
        await applyReceipts(db, [{ messageId, status: "delivered", callbackData: id, error: null }]);
        return messageId;
      },
    };
    await deliverQuestionnaire(db, fast, id);
    expect(await record(id)).toMatchObject({ whatsappStatus: "DELIVERED", whatsappMessageId: messageId });
  });

  it("the AI Employee finds the customer and separates their answers from its own view", async () => {
    const name = `Zed Motors ${run}`;
    const { reference } = await saved({ businessName: name });
    const facts = await askAdvisor(db, `What challenges does ${name} have?`, {});
    expect(facts).toMatchObject({ ok: true, reply: { customer: { reference }, said: [{ answer: "Slow customer response" }], view: null } });
    const advice = await askAdvisor(db, `What should we offer ${reference}?`, {});
    if (!advice.ok) throw new Error(advice.error);
    expect(advice.reply.view).toContain("AI Customer Service Employee: Not chosen by the customer");
    expect(await askAdvisor(db, "What does Unknown Company want?", {})).toMatchObject({ ok: false });

    const contact = await askAdvisor(db, `What is the phone number of ${name}?`, {});
    if (!contact.ok) throw new Error(contact.error);
    expect(contact.reply.said.map((x) => x.answer)).toEqual(["Sara Khan", "+92 300 1234567", "sara@example.test"]);
  });

  it("the daily clean-up never removes questionnaires", async () => {
    const { id } = await saved();
    await db.businessQuestionnaire.update({ where: { id }, data: { createdAt: new Date("2020-01-01") } });
    await pruneOldRecords(db, new Date("2020-01-02"));
    expect((await record(id)).id).toBe(id);
  });
});
