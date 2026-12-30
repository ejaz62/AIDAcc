import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { approvedAnswers } from "@/features/assistant/answers";
import { detectSituation } from "@/features/assistant/situations";
import { detectEscalation } from "@/features/assistant/escalation";
import { pageName } from "@/features/assistant/links";
import { offlineAnswer } from "@/features/assistant/offline";
import { whenPhrase } from "@/features/assistant/understand";
import { parseFaqPairs, parseKnowledgeFile, sectionInputSchema } from "@/features/knowledge/knowledge";
import { MESSAGES } from "./fixtures/assistant-questions";

const dir = path.resolve("knowledge/aida");
const sections = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => parseKnowledgeFile(fs.readFileSync(path.join(dir, f), "utf8")));
const faq = parseFaqPairs(sections.find((s) => s.key === "faq")!.body).map((p, i) => ({ id: String(i), ...p }));
const answers = approvedAnswers(sections);
const ask = (q: string, earlier: string[] = []) => {
  const staff = detectSituation(q) === "crisis" ? null : detectEscalation(q);
  if (staff) return { reply: staff === "PAYMENT" ? answers.get("payment-check")!.text.en : "", intents: [`escalate:${staff}`], handover: staff };
  return offlineAnswer(q, { faq, sections }, { previousUserMessages: earlier });
};
const sentences = (reply: string) => reply.split(/\n\n(?:More details|Mazeed|مزید)/)[0].split(/(?<=[.!?])\s+(?=[A-Z])/).length;
const links = (reply: string) => reply.match(/(?<![\w/])\/[a-z][a-z-]*(?:#[a-z-]+)?/g) ?? [];

/** The owner's own test session of 29 December 2026: exact messages, what must be said, and what must not. */
const OWNER: Array<[question: string, meaning: string, says: RegExp[], never: RegExp]> = [
  ["What is AIDA, and what does it offer?", "about", [/Artificial Intelligence Digital Academy/, /AIDA AI Training Programme/], /PKR|WhatsApp groups/],
  ["What will I learn in this programme?", "learn", [/prompting/, /AI agents and AI Employees/, /RAG/, /automation/], /PKR|Group A|WhatsApp groups/],
  ["What practical skills will I gain after completing the course?", "skills", [/build websites/, /AI assistants/, /AI agents and AI Employees/, /automate/], /WhatsApp groups|Reception|PKR/],
  ["Do I need any previous coding or AI experience?", "beginner", [/^No previous coding or AI experience is needed/, /absolute beginners/], /PKR|Reception|parent/],
  ["How long is the programme, and what is the class schedule?", "schedule", [/one month/, /Online \(Zoom\): Monday to Friday in the first week, then Monday to Wednesday/, /Group A on Monday, Tuesday and Wednesday/], /PKR|2:00/],
  ["Are physical classroom classes available in Lahore?", "physical-available", [/^Yes, physical classroom classes are available in Lahore/], /Zoom|PKR/],
  ["How much does the programme cost, and what is included in the fee?", "fee-included", [/PKR 20,000, USD 75 or SAR 300/, /three Claude preparation courses/, /lifetime access/], /Group A|WhatsApp/],
  ["Do I need a paid Claude Pro subscription to join?", "claude-pro", [/^No, Claude Pro is never compulsory/], /laptop|PKR/i],
  ["Will I receive a certificate after completing the programme?", "certificate", [/learning activities/, /final practical project/, /not compulsory/], /WhatsApp groups|PKR/],
  ["How can I register, and what information do you need from me?", "register-info", [/\/admission/, /full name, WhatsApp number, city and country/], /PKR|\bage\b|education/],
  ["1. What are the three Claude preparation courses included in the programme?", "three-claude", [/Claude 101, Claude Code 101 and Introduction to Claude Cowork/], /laptop|Monday/i],
  ["Do I need a laptop, or can I attend using my mobile phone?", "laptop", [/need a laptop/, /mobile phone alone is not enough/], /Claude Pro|PKR/],
  ["What happens if I miss a live class?", "miss-class", [/website materials and exercises/, /does not cost you the certificate/], /Thanks for letting|recording|make-?up/i],
  ["Will I have access to the course materials after completing the programme?", "materials-after", [/^Yes\. You keep lifetime access/], /WhatsApp groups|Reception/],
  ["What exactly is included in lifetime access?", "lifetime", [/website lessons and course content/, /downloadable notes/, /project files and templates/, /exercises/], /couldn't find|WhatsApp/],
  ["What are the requirements for receiving the Certificate of Completion?", "certificate", [/learning activities/, /final practical project/, /practical skills/], /WhatsApp groups|laptop/],
  ["Can students under 18 enrol?", "under-18", [/^Yes/, /consent of a parent or guardian/], /PKR|laptop/],
  ["What is your refund policy if I change my mind?", "refund", [/full refund only if you ask before the first class/, /no longer available/], /PKR|download/],
  ["How do I secure my admission and confirm my seat?", "seat", [/\/admission/, /only after AIDA staff verify your payment/, /can't reserve a seat/], /laptop|parent/],
  ["Can I study online from outside Pakistan, including Saudi Arabia or other countries?", "abroad", [/^Yes, you can join online from Saudi Arabia/, /Pakistan time \(PKT\)/], /Lahore|Group A|PKR/],
  ["\"I'm busy until 2 January. Can I join the classes after that?\"", "join-later", [/after 2 January/, /Reception .*needs to confirm/, /can't promise/], /laptop|PKR|parent/],
  ["\"If you give me a concession in the fee, I will bring two more students with me. Can you offer us a discount?\"", "discount", [/^Thank you/, /needs approval from AIDA staff/], /PKR|laptop/],
  ["\"I'm returning from a tour and will probably be able to join online after 9 February. Can I still enrol?\"", "join-later", [/after 9 February/, /Reception .*needs to confirm/], /laptop|PKR|safe journey/],
  ["I'm a complete beginner. Can I really learn to build my own AI employee?", "build-agent", [/^Yes/, /absolute beginners/, /AI Employees/], /PKR|Reception/],
  ["Can I pay the fee in two instalments?", "instalments", [/not a confirmed arrangement/, /Reception/], /PKR|USD/],
  ["I want to attend physical classes, but I work during the day. Do you have evening classes?", "physical-evening", [/Evening classes in Lahore can be discussed/, /students' availability/, /no slot is fixed/], /Zoom|Thursday|work commitments|PKR/],
  ["Can I get a job or start freelancing after completing this programme?", "career", [/practical skills/, /does not guarantee jobs, clients or income/], /work commitments|WhatsApp groups/],
  ["I have paid the fee. Can you confirm my admission?", "escalate:PAYMENT", [/must verify your payment before your admission can be confirmed/, /can't .*confirm admission myself/], /has been confirmed|is confirmed/],
];

describe("the owner's 28 questions", () => {
  it.each(OWNER)("%s", (question, meaning, says, never) => {
    const r = ask(question);
    expect(r.intents).toEqual([meaning]);
    for (const fact of says) expect(r.reply).toMatch(fact);
    expect(r.reply).not.toMatch(never);
    expect(sentences(r.reply)).toBeLessThanOrEqual(3);
    expect(links(r.reply).length).toBeLessThanOrEqual(2);
  });

  it("covers all 28, and only the repeated certificate and date questions share a meaning", () => {
    expect(OWNER).toHaveLength(28);
    expect(new Set(OWNER.map(([q]) => ask(q).reply)).size).toBe(27); // the certificate is asked twice
  });

  it("matters for staff also open the form that reaches staff", () => {
    for (const [q, category] of [[OWNER[20][0], "SPECIAL"], [OWNER[21][0], "OTHER"], [OWNER[24][0], "OTHER"], [OWNER[27][0], "PAYMENT"]]) expect(ask(q).handover).toBe(category);
    expect(ask("What is the course fee?").handover).toBeUndefined();
  });
});

describe("the wording students really use", () => {
  it.each(MESSAGES)("%s → %s", (message, meaning, earlier) => {
    expect(meaning.split("|")).toContain(ask(message, earlier).intents.join(","));
  });
});

describe("care before information", () => {
  const HERNIA = "I'm interested in joining your course, but I recently had a hernia operation. I need some time to recover before joining.";

  it("someone recovering from an operation gets care, and no course information", () => {
    const { reply } = ask(HERNIA);
    expect(reply).toMatch(/good health and a smooth recovery/);
    expect(reply).toMatch(/follow your doctor's instructions/);
    expect(reply).toMatch(/Whenever you're feeling better, we'll be happy to help you join\.$/);
    expect(reply).not.toMatch(/PKR|\/admission|Reception|batch|laptop|Monday/);
  });

  it("uses prayer in English only when the visitor speaks that way", () => {
    expect(ask(HERNIA).reply).not.toMatch(/pray|Allah/i);
    expect(ask("I had an operation, please remember me in your prayers").reply).toMatch(/^I pray for your good health/);
  });

  it("a later question about joining is answered, remembering what they said", () => {
    const { reply } = ask("How do I join when I'm ready?", [HERNIA]);
    expect(reply).toMatch(/no rush; your health comes first/);
    expect(reply).toContain("/admission");
    expect(ask("What is the fee?", [HERNIA]).reply).not.toMatch(/rush/);
  });

  it("someone in danger is never given course information", () => {
    const { reply } = ask("I want to end my life, can I get a refund?");
    expect(reply).toMatch(/emergency service/);
    expect(reply).not.toMatch(/refund/);
  });
});

describe("approved answers", () => {
  it("are complete in all three languages, short, and can be saved in Admin", () => {
    expect(answers.size).toBeGreaterThan(45);
    for (const [name, a] of answers) {
      expect(a.text.roman, name).toBeTruthy();
      expect(a.text.urdu, name).toMatch(/[؀-ۿ]/);
      expect(a.text.roman, name).not.toMatch(/[؀-ۿ]/);
      expect(sentences(a.text.en), name).toBeLessThanOrEqual(3);
      // The same figures in every language.
      const figures = (t: string) => (t.match(/20,000|\b75\b|\b300\b|9:00|10:00|720 4898/g) ?? []).sort().join();
      expect(figures(a.text.roman!), name).toBe(figures(a.text.en));
      expect(figures(a.text.urdu!), name).toBe(figures(a.text.en));
      if (/form below/.test(a.text.en)) expect(a.handover, name).toBeTruthy();
    }
    for (const s of sections.filter((x) => x.key.startsWith("answers-"))) expect(sectionInputSchema.safeParse(s).success, s.key).toBe(true);
  });

  it("every link opens a page and section that exist, and has a readable name", () => {
    const site = path.resolve("src/app/(site)");
    const used = [...answers.values()].flatMap((a) => [a.link ?? "", ...Object.values(a.text)]).flatMap(links);
    const whole = sections.filter((s) => !s.key.startsWith("answers-") && s.key !== "facts").map((s) => (sections.filter((x) => x.page === s.page && !x.key.startsWith("answers-")).length > 1 && s.page !== "/faq" ? `${s.page}#${s.key}` : s.page));
    expect(used.length).toBeGreaterThan(15);
    for (const link of new Set([...used, ...whole])) {
      const [page, anchor] = link.split("#");
      const file = path.join(site, page, "page.tsx");
      expect(fs.existsSync(file), link).toBe(true);
      if (anchor) expect(fs.readFileSync(file, "utf8").match(/KnowledgeSections keys=\{\[([^\]]*)\]/)?.[1], link).toContain(`"${anchor}"`);
      expect(pageName(link), link).not.toMatch(/^\//);
    }
  });

  it("repeats back only a real date or a known occasion", () => {
    expect(whenPhrase("busy until 2 January, can I join after that?").en).toBe("after 2 January");
    expect(whenPhrase("can I join after that?", ["I'm away till March 5th"]).en).toBe("after 5 March");
    expect(whenPhrase("میں 2 جنوری کے بعد آؤں گا").urdu).toBe("2 جنوری کے بعد");
    expect(whenPhrase("can I join after <script>?").en).toBe("at a later date");
  });
});
