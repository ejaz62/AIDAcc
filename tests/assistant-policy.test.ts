import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { channelAllowed, forWhatsApp } from "@/features/assistant/channel";
import { findProblem } from "@/features/assistant/guard";
import type { ModelRequest } from "@/features/assistant/claude";
import { ANSWER_INSTRUCTIONS, CHECK_INSTRUCTIONS, MASTER_INSTRUCTIONS } from "@/features/assistant/instructions";
import { offlineReply } from "@/features/assistant/offline";
import { evidenceText } from "@/features/assistant/retrieval";
import { answerMessage } from "@/features/assistant/service";
import { faq, register, sections } from "./fixtures/knowledge";

const read = (d: string) => fs.readdirSync(d).filter((f) => /\.(md|tsx?)$/.test(f)).map((f) => fs.readFileSync(path.join(d, f), "utf8"));
const sources = { faq, sections };
const knowledge = evidenceText(register.records);
const problem = (reply: string) => findProblem(reply, { knowledge, visitor: [] });

describe("certificate policy of 30 December 2026: learning, not attendance", () => {
  const OLD = /(?:attend|attendance at) every live class|har live class (?:attend|mein)|ہر لائیو کلاس/i;

  it("the old attendance rule is gone from the knowledge, the instructions and the website text", () => {
    const withoutRetired = read("knowledge/aida").map((t) => t.replace(/^retired:.*$/gm, ""));
    for (const text of [...withoutRetired, ...read("src/content"), ...read("src/components/home"), MASTER_INSTRUCTIONS, ANSWER_INSTRUCTIONS]) expect(text).not.toMatch(OLD);
  });

  it.each([
    ["What if I miss several live classes?", /Student Portal/],
    ["Can I still receive a certificate if I miss classes?", /^Yes, you can still qualify/],
    ["I missed half the programme. Can I catch up?", /Student Portal/],
    ["Do I need 100% attendance?", /100% attendance is not required/],
    ["What if I complete all the lessons and final project but cannot attend every class?", /missing classes alone does not disqualify you/],
    ["Is attendance compulsory for the certificate?", /100% attendance is not required/],
  ])("approved answer: %s", (question, expected) => {
    const reply = offlineReply(question, sources);
    expect(reply).toMatch(expected);
    expect(reply).toMatch(/learning activities/);
    expect(reply).toMatch(/final practical project/);
    expect(reply).not.toMatch(OLD);
  });

  it("an AI reply that repeats the old rule or promises the certificate is never shown", () => {
    for (const bad of ["You must attend every live class to get the certificate.", "The certificate requires attendance at all live classes.", "Certificate ke liye har live class attend karna zaroori hai.", "سرٹیفکیٹ کے لیے ہر لائیو کلاس میں حاضری ضروری ہے۔"]) expect(problem(bad), bad).toBe("old attendance rule");
    expect(problem("آپ Student Portal سے اسباق، نوٹس اور ویڈیوز کی مدد سے پڑھائی پوری کر سکتے ہیں۔")).toBe("videos promised");
    expect(problem("You will definitely get your certificate.")).toBe("certificate promised");
  });

  it("correct replies are not blocked", () => {
    for (const good of ["You do not need to attend every live class.", "No, 100% attendance is not required.", "Har live class attend karna lazmi nahi hai.", "You will receive the certificate when you complete the activities and the final practical project.", "ہر لائیو کلاس میں شرکت لازمی نہیں ہے۔"]) expect(problem(good), good).toBeNull();
  });
});

describe("WhatsApp uses the website's AI Employee", () => {
  const key = "k".repeat(40);

  it("the door is closed unless a long key is set and matches", () => {
    expect(channelAllowed("Bearer ", {})).toBe(false);
    expect(channelAllowed("Bearer short", { ASSISTANT_CHANNEL_KEY: "short" })).toBe(false);
    expect(channelAllowed(null, { ASSISTANT_CHANNEL_KEY: key })).toBe(false);
    expect(channelAllowed(`Bearer ${key}x`, { ASSISTANT_CHANNEL_KEY: key })).toBe(false);
    expect(channelAllowed(`Bearer ${key}`, { ASSISTANT_CHANNEL_KEY: key })).toBe(true);
  });

  it.each(["How much is the fee?", "Do I need 100% attendance?", "kal meri class miss ho gayi", "I want a refund", "کیا سرٹیفکیٹ ملے گا؟"])("gives the same decision on both channels: %s", async (message) => {
    const ask = (channel: "website" | "whatsapp") => answerMessage({ message, previousUserMessages: [], history: [{ role: "user", content: message }], register, ai: null, channel });
    expect(await ask("whatsapp")).toEqual(await ask("website"));
  });

  it("gives the model the same instructions, evidence and checks, plus one note about the missing form", async () => {
    const seen: Record<string, ModelRequest[]> = { website: [], whatsapp: [] };
    for (const channel of ["website", "whatsapp"] as const) {
      const complete = async (r: ModelRequest) => {
        seen[channel].push({ ...r, waitMs: 0 });
        return r.name === "check" ? { problems: [] } : { basis: "evidence", evidence: ["fee"], reply: "The fee is PKR 20,000, USD 75 or SAR 300.", handover: null };
      };
      await answerMessage({ message: "What is the fee?", previousUserMessages: [], history: [{ role: "user", content: "What is the fee?" }], register, ai: { complete }, channel });
    }
    const [site, wa] = [seen.website, seen.whatsapp];
    expect(site.map((r) => r.name)).toEqual(["reply", "check"]);
    expect(site[0].instructions).toContain(MASTER_INSTRUCTIONS);
    expect(site[1].instructions).toBe(CHECK_INSTRUCTIONS);
    expect(wa[0].context).toMatch(/This conversation is on WhatsApp/);
    expect([{ ...wa[0], context: wa[0].context.replace(/This conversation is on WhatsApp[^\n]*\n\n/, "") }, wa[1]]).toEqual(site);
  });

  it("changes only the form and the links", () => {
    const site = "https://example.org";
    expect(forWhatsApp("See /contact or /admission.", null, "en", site)).toBe("See https://example.org/contact or https://example.org/admission.");
    expect(forWhatsApp("The fee is PKR 20,000 and/or SAR 300.", null, "en", site)).toBe("The fee is PKR 20,000 and/or SAR 300.");
    for (const [q, lang] of [["I want a refund", "en"], ["mujhe refund chahiye, paise wapas karo", "roman"], ["مجھے ریفنڈ چاہیے، پیسے واپس کریں", "urdu"]] as const) {
      const text = offlineReply(q, sources, { previousUserMessages: [] });
      expect(forWhatsApp(`${text} ${{ en: "Please fill in the short form below.", roman: "Neeche diya gaya chhota sa form bhar dein.", urdu: "نیچے دیا گیا مختصر فارم پُر کریں۔" }[lang]}`, "REFUND", lang, site)).not.toMatch(/\bform\b|فارم/);
    }
  });
});
