import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { offlineReply, WELCOME } from "@/features/assistant/offline";
import { detectSituation, mentionsAbsence } from "@/features/assistant/situations";
import { parseFaqPairs, parseKnowledgeFile } from "@/features/knowledge/knowledge";

/**
 * Final acceptance tests: the official refund policy (both cases) and context-aware,
 * empathetic replies in English, Urdu and Roman Urdu — without invented promises.
 */
const dir = path.resolve("knowledge/aida");
const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith(".md"))
  .map((f) => parseKnowledgeFile(fs.readFileSync(path.join(dir, f), "utf8")));
const faq = parseFaqPairs(files.find((f) => f.key === "faq")!.body).map((p, i) => ({ id: `faq${i}`, ...p }));
const ask = (q: string, previous: string[] = []) => offlineReply(q, { faq, sections: files }, { previousUserMessages: previous });
const URDU = /[؀-ۿ]/;

/** Things the assistant must never promise on AIDA's behalf. */
const FORBIDDEN = [/exempt/i, /extra class/i, /private (class|tuition|lesson)/i, /recordings? (are|is) available (for|until)/i, /percent deduction/i, /\d+% (deduction|will be deducted)/i];
const noForbiddenPromises = (r: string) => {
  for (const p of FORBIDDEN) expect(r).not.toMatch(p);
};

describe("official refund policy", () => {
  it.each([
    ["Is my fee refundable if I change my mind before the course starts?", /full refund of the course fee only if you ask before the first class/],
    ["If I cancel after paying, how much will I get back?", /only if you ask before the first class/],
    ["What if I am dissatisfied after the first day's class?", /a full refund is no longer available/],
    ["کیا پہلی کلاس سے پہلے فیس واپس مل سکتی ہے؟", /صرف پہلی کلاس سے پہلے/],
    ["Agar main course shuru hone se pehle cancel kar doon to kitni fee wapas milegi?", /sirf pehli class se pehle/],
  ])("%s", (q, want) => {
    const r = ask(q);
    expect(r).toMatch(want);
    expect(r).toContain("/fees-admission#refund");
    expect(r).not.toMatch(/100%|no questions|without any questions|bank or transfer charges/i);
    noForbiddenPromises(r);
  });
});

describe("context-aware, empathetic replies", () => {
  it("eye treatment: care first, the website materials, the attendance rule, and get-well wishes", () => {
    const r = ask("I am unable to attend the coming class because I am going for eye treatment.");
    expect(r).toMatch(/^I'm sorry to hear that, and I hope your treatment goes smoothly/);
    expect(r).toContain("website materials and exercises");
    expect(r).toContain("attendance at every live class");
    expect(r).toMatch(/Wishing you a speedy recovery!$/);
    expect(r).not.toMatch(/doctor|medicine|should take|diagnos/i); // no medical advice
    noForbiddenPromises(r);
  });

  it.each([
    ["work", "I can't attend today's class because of an office meeting.", "work commitments do come up", "All the best with your work!"],
    ["family", "There is a family emergency, I will miss class tomorrow.", "very sorry to hear about this", "Our thoughts are with you."],
    ["travel", "I am travelling next week and will miss two classes.", "have a safe journey", "Safe travels!"],
  ])("%s absence: sympathetic opener, the materials and attendance facts, a kind closing", (_kind, q, opener, closing) => {
    const r = ask(q);
    expect(r).toContain(opener);
    expect(r).toContain("website materials");
    expect(r).toContain("every live class");
    expect(r.endsWith(closing)).toBe(true);
    noForbiddenPromises(r);
  });

  it("achievement: congratulations on their own, or with the answer when a question is asked", () => {
    expect(ask("I just launched my first website after the course!")).toBe(
      "Congratulations — that's a wonderful achievement! Keep practising and building; every project makes you stronger.",
    );
    const r = ask("I passed! Do you give a certificate?");
    expect(r).toMatch(/^Congratulations/);
    expect(r).toContain("AIDA Certificate of Completion");
  });

  it("frustration: acknowledges it and offers help", () => {
    const r = ask("I am frustrated, the class link is not working.");
    expect(r).toMatch(/^I'm sorry this has been frustrating/);
    expect(r).toContain("+92 322 720 4898");
  });

  it("a situation plus a real question gets both the care and the answer", () => {
    const r = ask("I am sick, can I still get a refund?");
    expect(r).toMatch(/^I'm sorry to hear that/);
    expect(r).toContain("full refund");
    expect(r).toMatch(/speedy recovery!$/);
  });

  it("Roman Urdu illness and Urdu travel are answered in the same language", () => {
    const roman = ask("Main bimar hoon, aaj class nahi aa sakta.");
    expect(roman).toMatch(/^Yeh sun kar afsos hua/);
    expect(roman).toContain("website materials");
    expect(roman).toMatch(/Aap jald sehatyab hon!$/);
    expect(roman).not.toMatch(URDU);

    const urdu = ask("میں سفر پر ہوں، کل کی کلاس میں شامل نہیں ہو سکوں گا۔");
    expect(urdu).toMatch(/^بتانے کا شکریہ/);
    expect(urdu).toContain("ویب سائٹ کے مواد");
    expect(urdu).toMatch(/سفر بخیر!$/);
  });

  it("recognises situations and absences without false alarms on ordinary questions", () => {
    expect(detectSituation("What is the course fee?")).toBeNull();
    expect(mentionsAbsence("What are the class timings?")).toBe(false);
    expect(detectSituation("Mera operation hai")).toBe("medical");
    expect(mentionsAbsence("kal chutti hai, class nahi le sakunga")).toBe(true);
    expect(ask("What is the course fee?")).not.toMatch(/sorry|Congratulations/);
  });
});

describe("full conversation and edge cases", () => {
  it("WhatsApp groups are student-run, not official", () => {
    const r = ask("Are the WhatsApp groups official AIDA groups?");
    expect(r).toContain("not managed by AIDA");
  });

  it("an unrelated question is answered honestly with Reception's details", () => {
    const r = ask("What is the weather in Lahore?");
    expect(r).toMatch(/couldn't find that/);
    expect(r).toContain("/contact");
  });

  it("a conversation switching English → Urdu → Roman Urdu keeps facts consistent", () => {
    const history: string[] = [];
    const turn = (q: string) => {
      const r = ask(q, [...history]);
      history.push(q);
      return r;
    };
    expect(turn("Aslamoalikum")).toBe(WELCOME);
    expect(turn("What is the course fee?")).toContain("PKR 20,000");
    const urdu = turn("کورس کی فیس کتنی ہے؟");
    expect(urdu).toMatch(URDU);
    expect(urdu).toContain("PKR 20,000");
    const roman = turn("Class timings kya hain?");
    expect(roman).toContain("raat 9:00 se 10:00 baje");
    expect(turn("laptop?")).toContain("Laptop zaroori hai"); // unclear follow-up keeps Roman Urdu
  });

  it("different questions get different answers (no single generic reply)", () => {
    const answers = new Set(
      ["course info", "fee", "refund", "class timings", "benefits", "instructor", "contact number", "certificate"].map((q) => ask(q)),
    );
    expect(answers.size).toBe(8);
  });
});
