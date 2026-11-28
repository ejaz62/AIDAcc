import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { detectEscalation, escalationReply } from "@/features/assistant/escalation";
import { offlineReply, WELCOME } from "@/features/assistant/offline";
import { ASSISTANT_INSTRUCTIONS } from "@/features/assistant/knowledge";
import { enquiryInputSchema, newReference } from "@/features/enquiries/enquiries";
import { parseFaqPairs, parseKnowledgeFile } from "@/features/knowledge/knowledge";

const dir = path.resolve("knowledge/aida");
const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".md"))
  .map((f) => parseKnowledgeFile(fs.readFileSync(path.join(dir, f), "utf8")));
const faq = parseFaqPairs(files.find((f) => f.key === "faq")!.body).map((p, i) => ({ id: `faq${i}`, ...p }));
const ask = (q: string) => offlineReply(q, { faq, sections: files });

describe("human escalation", () => {
  it.each([
    ["I want a refund of my fee", "REFUND"],
    ["Mujhe apni fee wapas chahiye", "REFUND"],
    ["مجھے ریفنڈ چاہیے", "REFUND"],
    ["I paid 15000 by Easypaisa yesterday but nobody confirmed", "PAYMENT"],
    ["Maine payment kar di hai, please verify my payment", "PAYMENT"],
    ["I lost my activation code", "CODE"],
    ["My code is not working", "CODE"],
    ["code nahi mila abhi tak", "CODE"],
    ["Please change my Gmail address", "EMAIL_CHANGE"],
    ["I gave the wrong email when I paid", "EMAIL_CHANGE"],
    ["I can't access my course in the portal", "ACCESS"],
    ["Someone else used my code", "ACCESS"],
    ["I want to make a complaint about the class", "COMPLAINT"],
    ["Mujhe shikayat karni hai", "COMPLAINT"],
    ["Can I get a special admission after the deadline?", "SPECIAL"],
    ["I want to talk to a human", "OTHER"],
  ])("%s → staff (%s)", (q, category) => {
    expect(detectEscalation(q)).toBe(category);
  });

  it.each([
    "Can I get a refund?",
    "Is the course fee refundable?",
    "Refund policy kya hai?",
    "paise wapas milenge?",
    "If I cancel after paying, how much will I get back?",
    "Agar main course shuru hone se pehle cancel kar doon to kitni fee wapas milegi?",
    "I am sick, can I still get a refund?",
    "How do I pay?",
    "What is the course fee?",
    "Do I need a laptop?",
    "Do I keep the project files and source code?",
    "What is an activation code?",
    "How do I sign in to the Student Portal?",
    "I am frustrated, the class link is not working.",
    "Aslamoalikum",
  ])("%s → answered by the assistant", (q) => {
    expect(detectEscalation(q)).toBeNull();
  });

  it("hand-over replies promise nothing and point to the form and Reception, in the visitor's language", () => {
    for (const lang of ["en", "roman", "urdu"] as const) {
      const r = escalationReply("REFUND", lang);
      expect(r).toContain("/contact");
      expect(r).not.toMatch(/approved|will be refunded|has been sent|guarantee/i);
    }
    expect(escalationReply("CODE", "en")).toMatch(/^This needs help from an AIDA staff member/);
    expect(escalationReply("CODE", "roman")).toMatch(/^Is ke liye AIDA staff/);
  });
});

describe("Student Portal answers", () => {
  it("explain Google sign-in and the one-time code", () => {
    const r = ask("How do I sign in to the Student Portal?");
    expect(r).toContain("Sign in with Google");
    expect(r).toContain("only once");
    expect(r).toContain("/portal");
    expect(ask("activation code kahan dalna hai?")).toContain("Student Portal");
    expect(ask("ایکٹیویشن کوڈ کیا ہے؟")).toContain("اسٹوڈنٹ پورٹل");
  });

  it("the welcome message is unchanged", () => {
    expect(ask("Assalam o alaikum")).toBe(WELCOME);
    expect(WELCOME).toBe("Aslamoalikum! Welcome to AIDA. How can I help you today?");
  });

  it("the AI briefing forbids approving payments, issuing codes or granting access", () => {
    expect(ASSISTANT_INSTRUCTIONS).toMatch(/never approve payments/i);
    expect(ASSISTANT_INSTRUCTIONS).toMatch(/activation codes/i);
  });
});

describe("enquiry form", () => {
  it("needs a name, a message and a way to reply", () => {
    expect(enquiryInputSchema.safeParse({ category: "REFUND", name: "Ali", message: "Please refund me" }).success).toBe(false);
    const ok = enquiryInputSchema.safeParse({ category: "nonsense", name: "Ali Khan", whatsapp: "0300 1234567", message: "Please refund me" });
    expect(ok.success && ok.data.category).toBe("OTHER");
    expect(enquiryInputSchema.safeParse({ category: "CODE", name: "Ali", email: "bad", message: "lost code" }).success).toBe(false);
  });

  it("references are short and readable", () => {
    expect(newReference()).toMatch(/^ENQ-[2-9A-HJ-NP-Z]{6}$/);
  });
});
