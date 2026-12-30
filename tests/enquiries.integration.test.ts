import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { sslFor } from "@/lib/db-ssl";
import { buildRegister } from "@/features/assistant/register";
import { handleAssistantMessage } from "@/features/assistant/service";
import { addEnquiryNote, createEnquiry, ENQUIRY_LIMITS, openEnquiry, updateEnquiry } from "@/features/enquiries/enquiries";
import { parseFaqPairs, parseKnowledgeFile } from "@/features/knowledge/knowledge";

const dir = path.resolve("knowledge/aida");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => parseKnowledgeFile(fs.readFileSync(path.join(dir, f), "utf8")));
const faq = parseFaqPairs(files.find((f) => f.key === "faq")!.body).map((p, i) => ({ id: `faq${i}`, ...p }));
const register = buildRegister({ sections: files, faq });
const url = process.env.DATABASE_URL;

describe.skipIf(!url)("human escalation (PostgreSQL)", () => {
  let db: PrismaClient;
  const ipHash = `enq-${randomUUID()}`.padEnd(64, "0").slice(0, 64);
  const siteUrl = new URL("http://localhost:3000");
  const staff = { id: null as unknown as string, email: `staff-${randomUUID().slice(0, 6)}@aida.test` };

  beforeAll(() => {
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url!, max: Number(process.env.DATABASE_POOL_MAX) || undefined, ssl: sslFor(url!) }) });
  });
  afterAll(async () => {
    const ids = (await db.supportEnquiry.findMany({ where: { ipHash }, select: { id: true } })).map((e) => e.id);
    await db.emailMessage.deleteMany({ where: { kind: "enquiry_alert", text: { contains: "ENQ-" }, createdAt: { gte: new Date(Date.now() - 600_000) } } });
    await db.supportEnquiry.deleteMany({ where: { id: { in: ids } } });
    await db.assistantConversation.deleteMany({ where: { ipHash } });
    await db.auditLog.deleteMany({ where: { actorEmail: staff.email } });
    await db.$disconnect();
  });

  it("the assistant hands a refund request to staff, and the form creates a real enquiry with the chat", async () => {
    const deps = { db, ipHash, now: new Date(), register, ai: { complete: async () => ({ basis: "conversation", evidence: [], reply: "AI must not answer this", handover: null }), dailyLimit: 1_000_000 } };
    const reply = await handleAssistantMessage({ message: "I want a refund of my fee please" }, deps);
    expect(reply.ok && reply.handover).toEqual({ category: "REFUND" });
    expect(reply.ok && reply.source).toBe("faq"); // not the AI, even when AI is configured
    expect(reply.ok && reply.reply).toMatch(/needs help from an AIDA staff member/);
    if (!reply.ok) return;

    // A policy question is still answered normally.
    const policy = await handleAssistantMessage({ conversationId: reply.conversationId, message: "Is the fee refundable?" }, { ...deps, ai: null });
    expect(policy.ok && policy.handover).toBeUndefined();

    const created = await createEnquiry(
      { category: "REFUND", name: "Sara Ahmed", email: "sara@example.test", message: "I want a refund of my fee please" },
      { db, ipHash, now: new Date(), siteUrl, source: "ASSISTANT", conversationId: reply.conversationId },
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.reference).toMatch(/^ENQ-/);

    const saved = await db.supportEnquiry.findUniqueOrThrow({ where: { id: created.enquiryId } });
    expect(saved).toMatchObject({ category: "REFUND", source: "ASSISTANT", status: "NEW", email: "sara@example.test" });
    expect(saved.context).toContain("Visitor: I want a refund of my fee please");
    expect(saved.context).toContain("Ask AIDA:");

    // Staff who receive notifications get an alert in the outbox.
    const alerts = await db.emailMessage.findMany({ where: { id: { in: created.emailIds } } });
    expect(alerts.every((a) => a.kind === "enquiry_alert" && a.subject.includes(created.reference))).toBe(true);

    // Staff follow-up is recorded.
    const opened = await openEnquiry(db, created.enquiryId);
    expect(opened?.reference).toBe(created.reference);
    expect((await db.supportEnquiry.findUniqueOrThrow({ where: { id: created.enquiryId } })).seenAt).not.toBeNull();
    expect(await addEnquiryNote(db, staff, created.enquiryId, "RESPONSE", "Called the student; refund processed by bank.")).toBe(true);
    expect((await db.supportEnquiry.findUniqueOrThrow({ where: { id: created.enquiryId } })).status).toBe("IN_PROGRESS");
    expect(await updateEnquiry(db, staff, created.enquiryId, { status: "RESOLVED", assignedToId: null })).toBe(true);
  });

  it("another visitor can't attach someone else's conversation", async () => {
    const reply = await handleAssistantMessage({ message: "I lost my activation code" }, { db, ipHash, now: new Date(), register, ai: null });
    if (!reply.ok) throw new Error("expected ok");
    const otherIp = "e".repeat(64);
    const created = await createEnquiry(
      { category: "CODE", name: "Someone Else", whatsapp: "0300 1234567", message: "trying to read the chat" },
      { db, ipHash: otherIp, now: new Date(), siteUrl, source: "ASSISTANT", conversationId: reply.conversationId },
    );
    if (!created.ok) throw new Error("expected ok");
    expect((await db.supportEnquiry.findUniqueOrThrow({ where: { id: created.enquiryId } })).context).toBeNull();
    await db.supportEnquiry.delete({ where: { id: created.enquiryId } });
  });

  it("rejects incomplete requests and limits repeated ones", async () => {
    const bad = await createEnquiry({ category: "CODE", name: "A", message: "x" }, { db, ipHash, now: new Date(), siteUrl, source: "ASSISTANT" });
    expect(bad).toMatchObject({ ok: false, status: 400 });
    let limited = false;
    for (let i = 0; i < ENQUIRY_LIMITS.perHour + 1; i++) {
      const r = await createEnquiry({ category: "OTHER", name: "Repeat Visitor", email: "r@example.test", message: `Request number ${i}` }, { db, ipHash, now: new Date(), siteUrl, source: "PORTAL" });
      if (!r.ok && r.status === 429) limited = true;
    }
    expect(limited).toBe(true);
  });
});
