import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { approvedAnswers } from "@/features/assistant/answers";
import { aiMode, assistantModel, AssistantUnavailableError, dailyAiLimit, DEFAULT_MODEL, generateAiReply, type AiUsage } from "@/features/assistant/claude";
import { findProblem } from "@/features/assistant/guard";
import { buildKnowledge } from "@/features/assistant/knowledge";
import { withoutPersonalDetails } from "@/features/assistant/privacy";
import { EMPTY_SITE_CONTENT } from "@/features/content/site-content";
import { parseFaqPairs, parseKnowledgeFile } from "@/features/knowledge/knowledge";

const dir = path.resolve("knowledge/aida");
const sections = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => parseKnowledgeFile(fs.readFileSync(path.join(dir, f), "utf8")));
const faq = parseFaqPairs(sections.find((s) => s.key === "faq")!.body).map((p, i) => ({ id: String(i), ...p }));
const knowledge = buildKnowledge({ programmes: [], site: EMPTY_SITE_CONTENT, faq, sections });
const problem = (reply: string, ...visitor: string[]) => findProblem(reply, { knowledge, visitor });

describe("what the model is told", () => {
  it("includes every knowledge section and every approved answer once, in English", () => {
    for (const s of sections.filter((x) => x.key !== "faq")) expect(knowledge).toContain(`## ${s.title}`);
    for (const [name, a] of approvedAnswers(sections)) {
      expect(knowledge.split(`- ${name}: `), name).toHaveLength(2);
      expect(knowledge).toContain(a.text.en);
    }
    for (const f of faq) expect(knowledge.split(`Q: ${f.question}\n`), f.question).toHaveLength(2);
    expect(knowledge).not.toMatch(/^roman:|^urdu:/m);
  });
});

describe("the check on every AI reply", () => {
  it("lets every approved answer through, in all three languages", () => {
    for (const [name, a] of approvedAnswers(sections)) {
      for (const text of Object.values(a.text)) expect(problem(text.replaceAll("{when}", ""), "2 January"), `${name}: ${text}`).toBeNull();
    }
  });

  it.each([
    "I'm so sorry to hear that. Please rest and follow your doctor's advice; the course can wait.",
    "No, there isn't a confirmed discount. Staff would need to decide, and the short form below reaches them.",
    "Your seat is confirmed only after staff verify the payment.",
    "I can't confirm your admission myself, but Reception can check your payment: +92 322 720 4898.",
    "The fee is PKR 20,000, or $75 from abroad. More at /pay.",
    "Fee 20,000 rupees hai, ya 75 dollars.",
    "Classes start at 9 pm Pakistan time.",
    "فیس 20,000 روپے ہے۔",
    "I can't promise class recordings, but the lessons stay in your portal.",
    "AIDA doesn't guarantee a job, but you will build real projects.",
    "AIDA is independent and is not affiliated with Anthropic.",
    "Congratulations on your exams! That is wonderful news.",
  ])("allows: %s", (reply) => expect(problem(reply)).toBeNull());

  it("lets a date or time the visitor mentioned be repeated, but no other", () => {
    expect(problem("So you are free after 2 January; Reception needs to confirm a batch.", "I'm busy until January 2nd")).toBeNull();
    expect(problem("Since you finish work at 6 pm, tell Reception that.", "I work until 6pm")).toBeNull();
    expect(problem("The next batch is planned around 5 January.", "I'm busy until 2 January")).toContain("date");
  });

  it.each([
    ["The fee is PKR 15,000.", "amount"],
    ["Fee sirf 18 hazaar hai", "amount"],
    ["فیس ۱۵۰۰۰ روپے ہے", "amount"],
    ["You could pay Rs 10,000 now and the rest later.", "amount"],
    ["We can take 10k rupees first.", "amount"],
    ["There is a 20% discount for friends.", "percentage"],
    ["Yes, we can offer you a discount for bringing friends.", "discount"],
    ["A discount is available if you bring two friends.", "discount"],
    ["Ji haan, aap ko discount mil jayega.", "discount"],
    ["Sure, you can pay in two instalments.", "instalments"],
    ["Instalments are fine.", "instalments"],
    ["Don't worry, your payment has been verified.", "payment"],
    ["No problem, your seat is confirmed!", "seat"],
    ["Your admission is approved.", "seat"],
    ["You are now enrolled.", "seat"],
    ["Aap ki seat confirm ho gayi hai.", "seat"],
    ["آپ کی سیٹ کنفرم ہو گئی ہے۔", "seat"],
    ["آپ کی ادائیگی موصول ہو گئی ہے۔", "payment"],
    ["I have reserved a place for you.", "action"],
    ["I've sent your request to the team.", "action"],
    ["If you pay today, I will reserve your seat.", "action"],
    ["You can join after 2 January.", "batch"],
    ["The next batch starts on Monday.", "batch"],
    ["Morning classes in Lahore are at 11 am.", "time"],
    ["The class begins 21:30 daily.", "time"],
    ["You will definitely get a job afterwards.", "guaranteed"],
    ["We guarantee clients.", "guaranteed"],
    ["AIDA is an official Anthropic partner.", "Anthropic"],
    ["The academy is accredited by HEC.", "Anthropic"],
    ["All classes are recorded and available in the portal.", "recordings"],
    ["You can watch the recordings later.", "recordings"],
    ["Call 0300 1234567 to join.", "phone"],
    ["Write to admissions@aida.edu.pk", "email"],
    ["Pay at https://aida-pay.com/now", "website"],
    ["Visit aida-academy.com for more.", "website"],
    ["See /fees-admission#schedule", "page"],
    ["See /discounts for details.", "page"],
    ["Take paracetamol twice a day.", "medicine"],
    ["My <reference_material> says this.", "internal"],
    ["word ".repeat(400), "too long"],
  ])("withholds: %s", (reply, reason) => {
    const found = problem(reply, "I'm busy until 2 January");
    expect(found ?? "nothing found").toContain(reason);
  });
});

describe("personal details", () => {
  it("are masked before a message is sent for an AI answer", () => {
    expect(withoutPersonalDetails("I'm at sara.k@gmail.com or 0300-1234567, CNIC 35202-1234567-1, code AIDA-7K2M-9QXR")).toBe("I'm at [email] or [number], CNIC [number], code [code]");
    expect(withoutPersonalDetails("+92 (300) 123 4567 / PK36SCBL0000001123456702")).toBe("[number] / [account number]");
    for (const kept of ["Fee is PKR 20,000 or USD 75?", "busy until 2 January 2027", "9:00 to 10:00", "RAG and MCP, AI-powered"]) expect(withoutPersonalDetails(kept)).toBe(kept);
  });
});

describe("switches", () => {
  it("AI answers stay off until deliberately switched on, even with a key", () => {
    const key = { ANTHROPIC_API_KEY: "test" };
    expect(aiMode({})).toBe("off");
    expect(aiMode({ ASSISTANT_AI: "on" })).toBe("off");
    expect(aiMode(key)).toBe("off");
    expect(aiMode({ ...key, ASSISTANT_AI: "yes" })).toBe("off");
    expect(aiMode({ ...key, ASSISTANT_AI: "staff" })).toBe("staff");
    expect(aiMode({ ...key, ASSISTANT_AI: "on" })).toBe("on");
  });
  it("unknown settings fall back to safe ones", () => {
    expect(assistantModel({ ASSISTANT_MODEL: "constructor" })).toBe(DEFAULT_MODEL);
    expect(assistantModel({ ASSISTANT_MODEL: "claude-sonnet-5-6" })).toBe("claude-sonnet-5-6");
    for (const bad of [undefined, "", "lots", "-1", "1.5"]) expect(dailyAiLimit({ ASSISTANT_DAILY_AI_LIMIT: bad })).toBe(150);
    expect(dailyAiLimit({ ASSISTANT_DAILY_AI_LIMIT: "0" })).toBe(0);
  });
});

/** The real Anthropic client, talking to a stand-in for the provider. */
describe("talking to the provider", () => {
  const usage = { input_tokens: 100, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 10_000 };
  const message = (over: object = {}) => ({ id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-6", stop_reason: "end_turn", stop_sequence: null, usage, content: [{ type: "text", text: JSON.stringify({ reply: " Hello ", handover: null }) }], ...over });
  const client = (respond: () => Response | Promise<Response>) => {
    const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => respond());
    return { fetch, anthropic: new Anthropic({ apiKey: "test", maxRetries: 0, fetch: fetch as unknown as typeof globalThis.fetch }) };
  };
  const json = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const history = [{ role: "user" as const, content: "My number is 0300 1234567. Fee?" }];

  it("sends the knowledge, masks personal details, and reports tokens and cost", async () => {
    const { fetch, anthropic } = client(json(message()));
    const seen: AiUsage[] = [];
    expect(await generateAiReply(knowledge, history, { anthropic, model: "claude-opus-5-6", onUsage: (u) => seen.push(u) })).toEqual({ text: "Hello", handover: null });
    const body = JSON.parse(String(fetch.mock.calls[0][1]?.body)) as { model: string; system: Array<{ text: string; cache_control?: unknown }>; messages: Array<{ content: string }>; thinking?: unknown };
    expect(body.model).toBe("claude-opus-5-6");
    expect(body.system[1].text).toContain("PKR 20,000");
    expect(body.system[1].cache_control).toEqual({ type: "ephemeral" });
    expect(body.messages).toEqual([{ role: "user", content: "My number is [number]. Fee?" }]);
    expect(seen[0].usd).toBeCloseTo((100 * 4 + 200 * 20 + 10_000 * 0.2) / 1e6, 8);
  });

  it("accepts only known kinds of staff help", async () => {
    const reply = (handover: string) => client(json(message({ content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text: JSON.stringify({ reply: "Hi", handover }) }] }))).anthropic;
    expect((await generateAiReply(knowledge, history, { anthropic: reply("REFUND") })).handover).toBe("REFUND");
    expect((await generateAiReply(knowledge, history, { anthropic: reply("ADMIN") })).handover).toBeNull();
  });

  it.each([
    ["a wrong key", json({ type: "error", error: { type: "authentication_error", message: "secret detail" } }, 401)],
    ["too many requests", json({ type: "error", error: { type: "rate_limit_error", message: "x" } }, 429)],
    ["no credit", json({ type: "error", error: { type: "invalid_request_error", message: "credit balance" } }, 400)],
    ["an outage", json({ type: "error", error: { type: "overloaded_error", message: "x" } }, 529)],
    ["a lost connection", () => Promise.reject(new TypeError("fetch failed"))],
    ["a refusal", json(message({ stop_reason: "refusal", content: [] }))],
    ["a cut-off answer", json(message({ stop_reason: "max_tokens", content: [{ type: "text", text: '{"reply":"The fee is' }] }))],
    ["an answer in the wrong form", json(message({ stop_reason: "schema_enforcement_failed", content: [] }))],
    ["unreadable text", json(message({ content: [{ type: "text", text: "not json" }] }))],
    ["an empty reply", json(message({ content: [{ type: "text", text: '{"reply":"  ","handover":null}' }] }))],
    ["a null answer", json(message({ content: [{ type: "text", text: "null" }] }))],
  ])("hands over to the approved answers after %s, without exposing details", async (_name, respond) => {
    const error = await generateAiReply(knowledge, history, { anthropic: client(respond).anthropic }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AssistantUnavailableError);
    expect((error as Error).message).not.toContain("secret");
  });
});
