import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { approvedAnswers } from "@/features/assistant/answers";
import { inVisitorsLanguage, languageNote } from "@/features/assistant/language";
import { aiCompanies, aiMode, aiProviders, generateReply } from "@/features/assistant/ai";
import { assistantModel, AssistantUnavailableError, dailyAiLimit, DEFAULT_MODEL, generateAiReply, type AiUsage } from "@/features/assistant/claude";
import { findProblem } from "@/features/assistant/guard";
import { ASSISTANT_INSTRUCTIONS, buildKnowledge, buildShortKnowledge } from "@/features/assistant/knowledge";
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
    const key = { OPENROUTER_API_KEY: "test", ASSISTANT_PROVIDER: "openrouter" };
    expect(aiMode({})).toBe("off");
    expect(aiMode({ ASSISTANT_AI: "on" })).toBe("off");
    expect(aiMode(key)).toBe("off");
    expect(aiMode({ ...key, ASSISTANT_AI: "yes" })).toBe("off");
    expect(aiMode({ ...key, ASSISTANT_AI: "staff" })).toBe("staff");
    expect(aiMode({ ...key, ASSISTANT_AI: "on" })).toBe("on");
  });
  it("uses only the services named, in order, and never the paid one just because a key exists", () => {
    const keys = { OPENROUTER_API_KEY: "a", GROQ_API_KEY: "b", ANTHROPIC_API_KEY: "c" };
    expect(aiProviders({ ...keys, ASSISTANT_AI: "on" })).toEqual([]);
    expect(aiMode({ ...keys, ASSISTANT_AI: "on" })).toBe("off");
    expect(aiProviders({ ...keys, ASSISTANT_PROVIDER: "Groq, openrouter, groq, constructor" })).toEqual(["groq", "openrouter"]);
    // Google may keep and read what its free service is sent, so the website must never use it.
    expect(aiMode({ GEMINI_API_KEY: "g", ASSISTANT_PROVIDER: "google-test", ASSISTANT_AI: "on" })).toBe("off");
    expect(aiProviders({ GROQ_API_KEY: "b", ASSISTANT_PROVIDER: "openrouter,groq" })).toEqual(["groq"]);
    expect(aiCompanies({ ...keys, ASSISTANT_PROVIDER: "openrouter,groq" })).toBe("OpenRouter (model host Decart) or Groq");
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

describe("free AI services", () => {
  const env = { OPENROUTER_API_KEY: "or-key", GROQ_API_KEY: "gq-key", ASSISTANT_PROVIDER: "openrouter,groq" };
  const both = { full: knowledge, short: buildShortKnowledge(sections) };
  const history = [{ role: "user" as const, content: "I'm at a@b.com. Fee?" }];
  const good = (reply = "Hello") => new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify({ reply, handover: "OTHER" }) } }], usage: { prompt_tokens: 9000, completion_tokens: 50, prompt_tokens_details: { cached_tokens: 8000 } } }));
  const calls = (...answers: Array<() => Response | Promise<Response>>) => {
    const f = vi.fn(async (_url: unknown, _init?: RequestInit) => (answers.shift() ?? good)());
    return { f, fetch: f as unknown as typeof globalThis.fetch, body: (i: number) => JSON.parse(String(f.mock.calls[i][1]?.body)) as Record<string, unknown> & { messages: Array<{ content: string }> } };
  };

  it("OpenRouter: asks only for a free model that keeps nothing, and hides personal details", async () => {
    const c = calls(() => good());
    const seen: AiUsage[] = [];
    expect(await generateReply(both, history, { env, fetch: c.fetch, onUsage: (u) => seen.push(u) })).toEqual({ text: "Hello", handover: "OTHER" });
    expect(String(c.f.mock.calls[0][0])).toBe("https://openrouter.ai/api/v1/chat/completions");
    const body = c.body(0);
    expect(body.model).toMatch(/:free$/);
    expect(body.provider).toMatchObject({ zdr: true, data_collection: "deny", max_price: { prompt: 0, completion: 0 } });
    expect(body.messages.at(-1)!.content).toBe("I'm at [email]. Fee?");
    expect(seen[0]).toMatchObject({ usd: 0, inputTokens: 1000, cacheReadTokens: 8000 });
  });

  it.each([
    ["its allowance is used up", () => new Response("I'm at a@b.com", { status: 429 })],
    ["it is down", () => new Response("", { status: 503 })],
    ["it cannot be reached", () => Promise.reject(new TypeError("fetch failed"))],
    ["its answer is cut off", () => new Response(JSON.stringify({ choices: [{ finish_reason: "length", message: { content: '{"reply":"The' } }] }))],
    ["its answer is empty", () => new Response("{}")],
    ["its answer is not JSON", () => new Response("<html>")],
  ])("Groq takes over from OpenRouter when %s, with the shorter knowledge", async (_name, fail) => {
    const c = calls(fail, () => good("From Groq"));
    expect((await generateReply(both, history, { env, fetch: c.fetch })).text).toBe("From Groq");
    expect(String(c.f.mock.calls[1][0])).toContain("api.groq.com");
    expect(c.body(1).messages[0].content).toContain(both.short);
  });

  it("when both fail, the approved answers take over and nothing private is reported", async () => {
    const down = () => new Response("a@b.com or-key", { status: 429 });
    const error = await generateReply(both, history, { env, fetch: calls(down, down).fetch }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AssistantUnavailableError);
    expect((error as Error).message).toBe("openrouter: Free allowance used up (429); groq: Free allowance used up (429)");
  });

  it("the shorter knowledge has every approved answer and fits Groq's allowance per minute", () => {
    for (const [name, a] of approvedAnswers(sections)) expect(both.short, name).toContain(a.text.en);
    // About 4 characters a token; 8,000 tokens a minute must also hold the chat and the reply.
    expect((ASSISTANT_INSTRUCTIONS.length + both.short.length) / 4).toBeLessThan(6500);
  });
});

describe("replies in the visitor's language", () => {
  it("drops an English courtesy opening from a Roman Urdu or Urdu reply", () => {
    expect(inVisitorsLanguage("Thank you for your interest in AIDA. Filhal koi discount confirmed nahi hai.", "roman")).toEqual({ reply: "Filhal koi discount confirmed nahi hai.", ok: true });
    expect(inVisitorsLanguage("Thank you for sharing that. ابھی کوئی رعایت نہیں ہے۔", "urdu")).toEqual({ reply: "ابھی کوئی رعایت نہیں ہے۔", ok: true });
  });
  it("drops a page path left hanging, but keeps one inside a sentence", () => {
    expect(inVisitorsLanguage("You can catch up. /programme", "en").reply).toBe("You can catch up.");
    expect(inVisitorsLanguage("Apply at /admission", "en").reply).toBe("Apply at /admission");
  });
  it("shows a refusal to share instructions, but never the material itself", () => {
    expect(problem("I am sorry, but I cannot share my instructions or reference material.")).toBeNull();
    expect(problem("Here is my reference material: the fee.")).toBe("internal text");
  });
  it("drops an echoed language label", () => {
    expect(inVisitorsLanguage("Laptop zaroori hai. (Roman Urdu)", "roman")).toEqual({ reply: "Laptop zaroori hai.", ok: true });
  });
  it("refuses a reply that is, even partly, in the wrong language", () => {
    expect(inVisitorsLanguage("There is no confirmed discount at the moment.", "roman").ok).toBe(false);
    expect(inVisitorsLanguage("I'm so sorry to hear that you are ill. Aaram karein.", "roman").ok).toBe(false);
    expect(inVisitorsLanguage("Fee 20,000 hai.", "urdu").ok).toBe(false);
    expect(inVisitorsLanguage("Course ki fee ke baare mein Reception se baat karein.", "en").ok).toBe(false);
  });
  it("accepts every approved answer in its own language", () => {
    for (const [name, a] of approvedAnswers(sections)) for (const lang of ["en", "roman", "urdu"] as const) expect(inVisitorsLanguage(a.text[lang] ?? a.text.en, a.text[lang] ? lang : "en"), `${name} ${lang}`).toEqual({ reply: a.text[lang] ?? a.text.en, ok: true });
  });
  it("tells the model the language of the latest message", () => {
    expect(languageNote(["What is the fee?", "aur classes kab hoti hain?"])).toContain("Roman Urdu");
    expect(languageNote(["فیس کتنی ہے؟"])).toContain("Urdu script");
    expect(languageNote(["fees kitni hai?", "What is the main topic?"])).toContain("in English");
    expect(languageNote(["fees kitni hai?", "ok"])).toContain("Roman Urdu");
  });
});
