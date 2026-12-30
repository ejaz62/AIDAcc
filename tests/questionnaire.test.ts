import { createHmac } from "node:crypto";
import fs from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { buildBrief, topicsOf } from "@/features/questionnaire/advisor";
import { answerText, answersSchema, CONTACT_FIELDS, fieldErrors, QUESTIONS, type Answers } from "@/features/questionnaire/questions";
import { businessKey } from "@/features/questionnaire/service";
import { BODY_MAX, createWhatsAppSender, readReceipts, renderTemplate, TEMPLATE_BODY, templateDefinition, templateValues, validSignature, whatsappConfig } from "@/features/questionnaire/whatsapp";

const sample = {
  businessName: "Al-Noor Traders",
  industries: ["Clothing & Fashion", "Retail"],
  location: "Lahore, Pakistan",
  platforms: ["Instagram", "WhatsApp Business"],
  enquiryHandling: ["Personally", "Other"],
  handlingOther: "My brother",
  challenges: ["Slow customer response", "Too many enquiries"],
  solutions: ["WhatsApp AI Assistant"],
  dailyEnquiries: "31–50",
  timeframe: "Immediately",
  roles: ["Business owner"],
  contactName: "Sara Khan",
  contactPhone: "0300 1234567",
};
const answers = (change: object = {}): Answers => answersSchema.parse({ ...sample, ...change });

describe("the ten approved questions", () => {
  it("has ten questions with the approved selection rules", () => {
    expect(QUESTIONS.map((q) => q.kind)).toEqual(["text", "multiple", "text", "multiple", "multiple", "multiple", "multiple", "single", "single", "multiple"]);
    expect(QUESTIONS.map((q) => ("options" in q ? q.options.length : 0))).toEqual([0, 10, 0, 9, 7, 9, 10, 7, 5, 7]);
  });

  it("accepts several answers where allowed, and only one for questions 8 and 9", () => {
    for (const q of QUESTIONS) {
      if (q.kind === "text") continue;
      const two = q.options.slice(0, 2);
      expect(answersSchema.safeParse({ ...sample, [q.id]: two }).success, q.text).toBe(q.kind === "multiple");
    }
  });

  it("names every question that is missing, and refuses options that are not on the list", () => {
    const empty = answersSchema.safeParse({});
    expect(Object.keys(fieldErrors(empty.error!, {})).sort()).toEqual([...QUESTIONS.map((q) => q.id), "contactName", "contactPhone"].sort());
    expect(answersSchema.safeParse({ ...sample, industries: ["Mining"] }).success).toBe(false);
    expect(answersSchema.safeParse({ ...sample, timeframe: "Next year" }).success).toBe(false);
  });

  it("needs the words for “Other”, and forgets them when “Other” is not chosen", () => {
    const raw = { ...sample, handlingOther: " ", businessName: "" };
    // Reported together with the other gaps, not only after they are fixed.
    expect(fieldErrors(answersSchema.safeParse(raw).error!, raw)).toEqual({ businessName: "Please enter your business name.", enquiryHandling: "Please write your answer for “Other”." });
    expect(answersSchema.safeParse({ ...sample, handlingOther: " " }).success).toBe(false);
    expect(answers({ roleOther: "typed, then unticked" }).roleOther).toBeNull();
    expect(answerText(answers(), "enquiryHandling")).toBe("Personally, Other: My brother");
  });

  it("asks whom to call back without touching the ten questions", () => {
    expect(CONTACT_FIELDS.map((f) => [f.id, f.optional])).toEqual([["contactName", false], ["contactPhone", false], ["contactEmail", true]]);
    expect(answers().contactEmail).toBeNull();
    expect(answers({ contactEmail: " Sara@Example.com " }).contactEmail).toBe("sara@example.com");
    for (const contactPhone of ["+92 300 1234567", "0049 (30) 123-4567"]) expect(answers({ contactPhone }).contactPhone).toBe(contactPhone);
    for (const bad of [{ contactPhone: "call me" }, { contactPhone: "12345" }, { contactName: "" }, { contactEmail: "sara@" }]) {
      expect(Object.keys(fieldErrors(answersSchema.safeParse({ ...sample, ...bad }).error!, bad))).toEqual(Object.keys(bad));
    }
  });

  it("recognises the same business name in other spellings", () => {
    expect(businessKey("Al-Noor  TRADERS.")).toBe(businessKey("al noor traders"));
    expect(businessKey("نور ٹریڈرز")).toBe("نور ٹریڈرز");
  });
});

describe("WhatsApp message", () => {
  const at = { reference: "BQ-7K3PQM", createdAt: new Date("2026-12-31T20:05:00Z") };

  it("contains the reference, Pakistan date and time, and all ten questions with their answers", () => {
    const text = renderTemplate(templateValues({ ...answers(), ...at }));
    expect(text).toContain("Reference: BQ-7K3PQM");
    expect(text).toContain("Contact: Sara Khan, 0300 1234567\n");
    expect(text).toMatch(/Received: 1 Jan 2027,? .*01:05 PKT/);
    for (const [i, q] of QUESTIONS.entries()) expect(text).toContain(`*${i + 1}. ${q.text}*\n${answerText(answers(), q.id)}`);
    expect(TEMPLATE_BODY.match(/\{\{\d+\}\}/g)).toHaveLength(13);
    expect(templateDefinition().components[0].example.body_text[0]).toHaveLength(13);
    expect(TEMPLATE_BODY).not.toMatch(/^\{\{|\}\}$/);
  });

  it("is documented with the exact text to register with Meta", () => {
    expect(fs.readFileSync("DEPLOYMENT.md", "utf8").replace(/\r\n/g, "\n")).toContain(`\`\`\`text\n${TEMPLATE_BODY}\n\`\`\``);
  });

  it("removes line breaks, which Meta refuses, and stays within Meta's limit", () => {
    const all = Object.fromEntries(QUESTIONS.flatMap((q) => (q.kind === "multiple" ? [[q.id, [...q.options]], [q.other, "long words ".repeat(18)]] : [])));
    const values = templateValues({ ...answers({ ...all, businessName: "A\n\n\tB      C" }), ...at });
    expect(values[2]).toBe("Sara Khan, 0300 1234567");
    expect(values[3]).toBe("A B C");
    expect(renderTemplate(values).length).toBeLessThanOrEqual(BODY_MAX);
    expect(values.some((v) => v.endsWith("(more in Admin)"))).toBe(true);
    expect(values.every((v) => v.length > 0)).toBe(true);
  });

  it("is off without settings, and sends to +92 322 720 4898 by default", () => {
    expect(whatsappConfig({})).toBeNull();
    expect(whatsappConfig({ WHATSAPP_ACCESS_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "123" })?.to).toBe("923227204898");
  });

  it("sends the approved template, and never shows the key in an error", async () => {
    const config = whatsappConfig({ WHATSAPP_ACCESS_TOKEN: "secret-key", WHATSAPP_PHONE_NUMBER_ID: "123" })!;
    const ok = vi.fn(async (_url: string, _init: RequestInit) => Response.json({ messages: [{ id: "wamid.1" }] }));
    expect(await createWhatsAppSender(config, ok as unknown as typeof fetch).send(["a", "b"], "record1")).toBe("wamid.1");
    const [url, init] = ok.mock.calls[0];
    expect(url).toBe("https://graph.facebook.com/v27.0/123/messages");
    expect(JSON.parse(init.body as string)).toMatchObject({ to: "923227204898", type: "template", biz_opaque_callback_data: "record1", template: { name: "aida_business_questionnaire", language: { code: "en" } } });
    const refused = async () => Response.json({ error: { code: 190, message: "Bad token secret-key" } }, { status: 401 });
    await expect(createWhatsAppSender(config, refused as unknown as typeof fetch).send([], "r")).rejects.toThrow("WhatsApp refused the message (190): Bad token [key]");
  });

  it("trusts only receipts signed by Meta", () => {
    const body = '{"entry":[]}';
    const good = `sha256=${createHmac("sha256", "app-secret").update(body).digest("hex")}`;
    expect(validSignature(body, good, "app-secret")).toBe(true);
    expect(validSignature(`${body} `, good, "app-secret")).toBe(false);
    expect(validSignature(body, null, "app-secret")).toBe(false);
  });

  it("reads receipts and ignores other webhook content", () => {
    const value = { statuses: [{ id: "wamid.1", status: "failed", biz_opaque_callback_data: "rec", errors: [{ code: 131026, title: "Undeliverable" }] }, { id: "wamid.2", status: "played" }], messages: [{ id: "x" }] };
    expect(readReceipts({ entry: [{ changes: [{ value }] }] })).toEqual([{ messageId: "wamid.1", status: "failed", callbackData: "rec", error: "Not delivered (131026): Undeliverable" }]);
    for (const odd of [null, {}, { entry: "x" }, { entry: [null, { changes: [null] }] }]) expect(readReceipts(odd)).toEqual([]);
  });
});

describe("AI Employee: customer answers and AIDA's suggestions stay apart", () => {
  it("marks which services the customer chose and which AIDA suggests", () => {
    const brief = buildBrief(answers());
    expect(brief.services).toEqual([
      expect.objectContaining({ name: "WhatsApp AI Assistant", chosen: true }),
      expect.objectContaining({ name: "AI Customer Service Employee", chosen: false, why: expect.stringContaining("Not chosen by the customer") }),
    ]);
    expect(brief.followUps[0]).toContain("Immediately");
    expect(brief.notKnown).toContain("Budget");
  });

  it("does not guess when the answers point nowhere", () => {
    const brief = buildBrief(answers({ solutions: ["Need advice"], challenges: ["Other"], challengeOther: "Staff leave often" }));
    expect(brief.services).toEqual([]);
    expect(brief.followUps.join(" ")).toContain("Staff leave often");
  });

  it("understands what a question is about", () => {
    expect(topicsOf("What challenges do they have?")).toEqual(["challenges"]);
    expect(topicsOf("Tell me about them")).toHaveLength(10);
  });
});
