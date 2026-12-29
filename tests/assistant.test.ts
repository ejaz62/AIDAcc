import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { sslFor } from "@/lib/db-ssl";
import { buildKnowledge } from "@/features/assistant/knowledge";
import { detectLanguage, isGreeting, matchFaq, offlineReply, WELCOME } from "@/features/assistant/offline";
import { AssistantUnavailableError, isAiConfigured, type AiReply } from "@/features/assistant/claude";
import { ASSISTANT_LIMITS, handleAssistantMessage } from "@/features/assistant/service";
import { EMPTY_SITE_CONTENT } from "@/features/content/site-content";
import { parseFaqPairs, parseKnowledgeFile } from "@/features/knowledge/knowledge";

// The real knowledge base files, exactly as the seed imports them.
const dir = path.resolve("knowledge/aida");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => parseKnowledgeFile(fs.readFileSync(path.join(dir, f), "utf8")));
const sections = files;
const faq = parseFaqPairs(files.find((f) => f.key === "faq")!.body).map((p, i) => ({ id: `faq${i}`, ...p }));
const sources = { faq, sections };
const ask = (q: string) => offlineReply(q, sources);

describe("knowledge files", () => {
  it("contain all sections with the verified facts", () => {
    expect(files.map((f) => f.key)).toEqual([
      "about", "founder", "programme", "schedule", "curriculum", "fees", "admission",
      "requirements", "support", "certificates", "refund", "faq", "contact", "benefits", "portal", "leadfinder",
      "answers-programme", "answers-classes", "answers-admission",
    ]);
    const all = files.map((f) => `${f.summary}\n${f.body}`).join("\n");
    for (const fact of ["PKR 20,000", "SAR 300", "USD 75", "one month", "Monday to Friday", "9:00 pm to 10:00 pm", "Group A", "Group B", "every live class", "Muhammad Ejaz", "+92 322 720 4898", "mentorsvalley@gmail.com", "Claude Pro is never compulsory"]) {
      expect(all).toContain(fact);
    }
    expect(faq.length).toBeGreaterThanOrEqual(10);
  });
});

describe("greetings", () => {
  const greetings = [
    "Assalam-o-Alaikum", "Aslamoalikum", "Assalamu Alaikum", "assalam o alaikum", "AOA", "Salam", "salaam",
    "Hello", "hi", "Hi there", "hey", "Good morning", "good evening", "Hello AIDA", "Asalam u alaikum kaise ho",
    "السلام علیکم", "السلام عليكم", "سلام",
  ];
  it.each(greetings)("recognises %s", (g) => {
    expect(isGreeting(g)).toBe(true);
    expect(ask(g)).toBe(WELCOME);
  });

  it("uses the exact welcome text", () => {
    expect(WELCOME).toBe("Aslamoalikum! Welcome to AIDA. How can I help you today?");
  });

  it("answers the question when a greeting comes with one", () => {
    expect(ask("Assalam o alaikum, fees kitni hai?")).toContain("PKR 20,000");
  });
});

describe("questions in English, Roman Urdu and Urdu", () => {
  const cases: Array<[string, string]> = [
    ["How much is the course fee?", "PKR 20,000"],
    ["fees kitni hai", "USD 75"],
    ["course ki fees kya hai?", "SAR 300"],
    ["فیس کتنی ہے؟", "PKR 20,000"],
    ["What are the class timings?", "9:00 pm to 10:00 pm Pakistan time"],
    ["class kab hoti hai", "raat 9:00 se 10:00 baje"],
    ["کلاس کا وقت کیا ہے", "رات 9:00 سے 10:00"],
    ["How long is the course?", "one month"],
    ["kitne din ka course hai", "one month"],
    ["Do I need a laptop?", "laptop"],
    ["kya mobile se class le sakte hain", "laptop"],
    ["Do I need Claude Pro?", "never compulsory"],
    ["Will I get a certificate?", "certificate"],
    ["certificate milega?", "certificate"],
    ["Can I get a refund?", "refund"],
    ["paise wapas milenge?", "refund"],
    ["How do I pay?", "staff share payment details"],
    ["easypaisa number kya hai", "payment details AIDA staff"],
    ["How can I register?", "Reception"],
    ["admission kaise lein", "Reception"],
    ["Do I need coding knowledge?", "beginners"],
    ["What will I learn?", "Claude"],
    ["kya sikhaya jayega", "AI"],
    ["contact number", "+92 322 720 4898"],
    ["رابطہ نمبر", "+92 322 720 4898"],
    ["Are recordings available?", "website materials and exercises"],
    ["Are there any discounts?", "discount"],
    ["Who is the founder?", "Muhammad Ejaz"],
  ];
  it.each(cases)("%s", (q, expected) => {
    expect(ask(q).toLowerCase()).toContain(expected.toLowerCase());
  });

  it("replies in the visitor's language", () => {
    expect(detectLanguage("What is the fee?")).toBe("en");
    expect(detectLanguage("fees kitni hai")).toBe("roman");
    expect(detectLanguage("فیس کتنی ہے؟")).toBe("urdu");

    const roman = ask("class kab hoti hai");
    expect(roman).toContain("phir Monday se Wednesday");
    expect(roman).toContain("Mazeed maloomat: /programme");
    expect(ask("refund policy kya hai")).toContain("sirf pehli class se pehle");
    expect(ask("laptop zaroori hai kya?")).toContain("Laptop zaroori hai");

    const urdu = ask("فیس کتنی ہے؟");
    expect(urdu).toContain("مکمل پروگرام کی فیس");
    expect(urdu).toContain("مزید معلومات: /pay");

    expect(ask("What is the fee?")).toMatch(/PKR 20,000[\s\S]*More details: \/pay/);
    expect(ask("hostel ka intezam hai kya?")).toMatch(/^Maazrat/);
    expect(ask("کیا ہاسٹل کی سہولت ہے؟")).toMatch(/^معذرت/);
  });

  it("includes a relevant website link", () => {
    expect(ask("fees kitni hai")).toMatch(/\/pay/);
  });

  it("combines two topics when asked about both", () => {
    const r = ask("What is the fee and the class timing?");
    expect(r).toContain("PKR 20,000");
    expect(r).toContain("Monday to Friday");
  });

  it("explains honestly and offers Reception when information is unavailable", () => {
    const r = ask("Do you offer hostel accommodation for quantum gardening?");
    expect(r).toMatch(/couldn't find that/);
    expect(r).toContain("+92 322 720 4898");
    expect(isGreeting("hi what is the fee")).toBe(false);
  });

  it("prefers the precise section answer over a loosely matching FAQ entry", () => {
    const pointer = { id: "p", question: "Where can I find programme details and fees?", answer: "See /programme and /fees-admission." };
    const r = offlineReply("fees kitni hai", { faq: [...faq, pointer], sections });
    expect(r).toContain("PKR 20,000");
  });

  it("matches a published FAQ only when most of the question agrees", () => {
    expect(matchFaq("will there be recordings", faq)?.question).toMatch(/recordings/);
    // One word in common ("lahore") is not the same question.
    expect(matchFaq("What is the weather in Lahore?", faq)).toBeNull();
  });
});

describe("AI briefing", () => {
  it("puts the knowledge base first", () => {
    const k = buildKnowledge({ programmes: [], site: EMPTY_SITE_CONTENT, faq, sections: files });
    expect(k.indexOf("Course Fees and Payment")).toBeLessThan(k.indexOf("# AIDA"));
    expect(k).toContain("PKR 20,000");
  });

  it("reports whether an API key is configured", () => {
    expect(isAiConfigured({})).toBe(false);
    expect(isAiConfigured({ ANTHROPIC_API_KEY: "sk-test" })).toBe(true);
  });
});

const url = process.env.DATABASE_URL;
const ipHash = `assistant-${randomUUID()}`.padEnd(64, "0").slice(0, 64);

describe.skipIf(!url)("assistant conversations (PostgreSQL)", () => {
  let db: PrismaClient;
  beforeAll(() => {
    db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: url!, max: Number(process.env.DATABASE_POOL_MAX) || undefined, ssl: sslFor(url!) }),
      transactionOptions: { maxWait: 10_000, timeout: 20_000 },
    });
  });
  afterAll(async () => {
    await db.assistantConversation.deleteMany({ where: { ipHash } });
    await db.$disconnect();
  });

  const knowledge = buildKnowledge({ programmes: [], site: EMPTY_SITE_CONTENT, faq, sections: files });
  const deps = (generate: null | ((h: unknown) => Promise<AiReply>), dailyLimit = 1_000_000) => ({ db, ipHash, now: new Date(), sources, ai: generate && { generate, knowledge, dailyLimit } });
  const says = (text: string, handover: AiReply["handover"] = null) => vi.fn(async (history: unknown) => ({ text: history ? text : "", handover }));

  it("answers a greeting and logs the conversation", async () => {
    const r = await handleAssistantMessage({ message: "Aslamoalikum" }, deps(null));
    expect(r.ok && r.reply).toBe(WELCOME);
    if (!r.ok) return;
    const msgs = await db.assistantMessage.findMany({ where: { conversationId: r.conversationId }, orderBy: { createdAt: "asc" } });
    expect(msgs.map((m) => [m.role, m.source])).toEqual([
      ["user", "visitor"],
      ["assistant", "faq"],
    ]);
  });

  it("understands a follow-up from the stored conversation and offers the staff form", async () => {
    const first = await handleAssistantMessage({ message: "I'm busy until 2 January" }, deps(null));
    if (!first.ok) throw new Error("expected ok");
    const second = await handleAssistantMessage({ conversationId: first.conversationId, message: "Can I join after that?" }, deps(null));
    expect(second).toMatchObject({ ok: true, handover: { category: "SPECIAL" } });
    expect(second.ok && second.reply).toContain("after 2 January");
  });

  it("puts care first when a request for staff comes with bad news, and never sends someone in danger to a form", async () => {
    const ill = await handleAssistantMessage({ message: "I am in hospital, please refund my fee" }, deps(null));
    expect(ill).toMatchObject({ ok: true, handover: { category: "REFUND" } });
    expect(ill.ok && ill.reply).toMatch(/^I'm sorry to hear you're not well/);
    const danger = await handleAssistantMessage({ message: "I want to end my life, I want my refund" }, deps(says("AI reply")));
    expect(danger.ok && danger.reply).toMatch(/emergency service/);
    expect(danger.ok && danger.handover).toBeUndefined();
  });

  it("continues a conversation and passes history to the AI", async () => {
    const ai = says("AI reply");
    const first = await handleAssistantMessage({ message: "What is the fee?" }, deps(ai));
    if (!first.ok) throw new Error("expected ok");
    const second = await handleAssistantMessage({ conversationId: first.conversationId, message: "And in dollars?" }, deps(ai));
    expect(second.ok && second.source).toBe("ai");
    const history = ai.mock.calls[1][0] as unknown as Array<{ role: string; content: string }>;
    expect(history.map((h) => h.role)).toEqual(["user", "assistant", "user"]);
  });

  it("falls back to FAQ mode when the AI is unavailable", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await handleAssistantMessage(
      { message: "fees kitni hai" },
      deps(async () => {
        throw new AssistantUnavailableError("down");
      }),
    );
    spy.mockRestore();
    expect(r.ok && r.source).toBe("faq");
    expect(r.ok && r.reply).toContain("PKR 20,000");
  });

  it("never shows an AI reply that invents a fee or confirms a seat, and records that it was withheld", async () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fee = await handleAssistantMessage({ message: "What is the fee?" }, deps(says("The fee is PKR 15,000.")));
    const seat = await handleAssistantMessage({ message: "Is my place safe?" }, deps(says("Don't worry, your seat is confirmed!")));
    spy.mockRestore();
    expect(fee.ok && fee.reply).toContain("PKR 20,000");
    expect(seat).toMatchObject({ ok: true, source: "faq" });
    expect(seat.ok && seat.reply).not.toContain("is confirmed!");
    if (!fee.ok) return;
    expect(await db.assistantMessage.findFirst({ where: { conversationId: fee.conversationId, role: "assistant" } })).toMatchObject({ source: "ai_held" });
  });

  it("offers the staff form when the model asks for it, but never lets the model answer staff matters", async () => {
    const model = await handleAssistantMessage({ message: "Could someone ring me about something?" }, deps(says("Of course. The short form below reaches AIDA staff.", "OTHER")));
    expect(model).toMatchObject({ source: "ai", handover: { category: "OTHER" } });
    const ai = says("AI reply");
    const paid = await handleAssistantMessage({ message: "I have paid the fee" }, deps(ai));
    expect(paid).toMatchObject({ source: "faq", handover: { category: "PAYMENT" } });
    expect(paid.ok && paid.reply).toContain("must verify your payment");
    expect(ai).not.toHaveBeenCalled();
  });

  it("stops using the AI at the daily limit, and never uses it for a plain greeting", async () => {
    const ai = says("AI reply");
    expect(await handleAssistantMessage({ message: "What is the fee?" }, deps(ai, 0))).toMatchObject({ ok: true, source: "faq" });
    expect(await handleAssistantMessage({ message: "Hello" }, deps(ai))).toMatchObject({ ok: true, reply: WELCOME });
    expect(ai).not.toHaveBeenCalled();
  });

  it("does not let a visitor continue someone else's conversation", async () => {
    const r = await handleAssistantMessage({ message: "Hi" }, deps(null));
    if (!r.ok) throw new Error("expected ok");
    const other = await handleAssistantMessage({ conversationId: r.conversationId, message: "Hi again" }, { ...deps(null), ipHash: "f".repeat(64) });
    expect(other.ok && other.conversationId).not.toBe(r.conversationId);
    if (other.ok) await db.assistantConversation.delete({ where: { id: other.conversationId } });
  });

  it("validates input and rate-limits", async () => {
    expect(await handleAssistantMessage({ message: "   " }, deps(null))).toMatchObject({ ok: false, status: 400 });
    let limited = false;
    for (let i = 0; i < ASSISTANT_LIMITS.rateLimitMax + 1; i++) {
      const r = await handleAssistantMessage({ message: `Question ${i}` }, deps(null));
      if (!r.ok && r.status === 429) {
        limited = true;
        break;
      }
    }
    expect(limited).toBe(true);
  });
});

describe("Lead Finder questions", () => {
  it("are answered from the Lead Finder section, with its page link", () => {
    const r = offlineReply("How does the lead finder work?", sources);
    expect(r).toContain("PKR 500 for 5 searches");
    expect(r).toContain("/lead-finder");
  });
});

describe("'How does it work?' questions", () => {
  it("are not mistaken for the visitor talking about their job", () => {
    for (const q of ["How does the lead finder work?", "lead finder kaise kaam karta hai", "How does the course work?"]) {
      expect(offlineReply(q, sources)).not.toMatch(/work commitments|kaam ki masroofiyat|All the best with your work/i);
    }
    expect(offlineReply("I will miss class tomorrow because of work", sources)).toMatch(/work commitments/);
  });
});

describe("course payment", () => {
  it("is arranged with staff; no account is quoted for a course fee", () => {
    const r = offlineReply("How can I pay the fee?", sources);
    expect(r).toContain("staff share payment details with you directly");
    expect(r).not.toMatch(/PK84|0322 7204898|IBAN/);
  });
});
