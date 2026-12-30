import { describe, expect, it } from "vitest";
import { contradiction, positionOf } from "@/features/assistant/claims";
import { buildRegister, FACTS_SECTION } from "@/features/assistant/register";
import { faq, register, sections } from "./fixtures/knowledge";
import { RIGHT, WRONG } from "./fixtures/knowledge-statements";

const approved = positionOf(register.records);

/** Statements without any wrong figure that would still mislead a student. */
const MISLEADING: Record<string, string[]> = {
  "days and schedule": [
    "Online classes are held on Tuesday and Thursday.",
    "Online classes run Monday to Saturday.",
    "Group A meets on Thursday, Friday and Saturday.",
    "Group B classes are Monday to Wednesday.",
    "There are live online classes on Sunday.",
    "Physical classes in Lahore are on Saturday and Sunday.",
    "Online classes hafte aur itwar ko hoti hain.",
    "Lahore ki classes Monday se Friday hoti hain.",
    "آن لائن کلاسز ہفتہ اور اتوار کو ہوتی ہیں۔",
    "لاہور کی کلاسز پیر سے جمعہ ہوتی ہیں۔",
    "Lahore classes are at 9:00 pm.",
    "The online class time is flexible.",
  ],
  "online and classroom": [
    "We have a branch in Karachi.",
    "Physical classes are also available in Islamabad.",
    "AIDA ka campus Dubai mein hai.",
    "ہماری اسلام آباد میں برانچ ہے۔",
    "کراچی میں کلاس روم موجود ہے۔",
  ],
  length: ["The programme lasts two months.", "It is a 6-week course.", "This is a three month programme.", "Course do mahine ka hai.", "پروگرام دو ماہ کا ہے۔", "یہ کورس تین ہفتے کا ہے۔"],
  "attendance and certificate": [
    "Attendance is compulsory for all students.",
    "You must attend the live classes to pass.",
    "Haziri lazmi hai.",
    "حاضری لازمی ہے۔",
    "If you miss three classes you will not get the certificate.",
    "Students who miss classes lose their certificate.",
    "Agar aap 3 classes miss karein to certificate nahi milega.",
    "Every student receives a certificate.",
    "The certificate is automatic.",
    "You have to pass a final exam.",
  ],
  "fees and payment": [
    "A discount is available for students.",
    "We offer scholarships.",
    "You can pay in two instalments.",
    "Fees qiston mein de sakte hain.",
    "فیس قسطوں میں دی جا سکتی ہے۔",
    "The fee can be paid after the course.",
    "A refund is possible after the first class.",
    "طلبہ کے لیے رعایت دستیاب ہے۔",
  ],
  "availability and unpublished information": [
    "The next batch starts next Monday.",
    "The new batch begins soon after Eid.",
    "Class recordings are available in the portal.",
    "Classes are not recorded.",
    "Classes ki recording mil jayegi.",
    "کلاسز کی ریکارڈنگ دستیاب ہے۔",
  ],
  "requirements and commitments": [
    "Coding experience is required.",
    "A laptop is optional.",
    "A laptop is not compulsory.",
    "A mobile phone is enough for the course.",
    "Laptop zaroori nahi.",
    "لیپ ٹاپ ضروری نہیں۔",
    "Claude Pro is mandatory.",
    "AIDA is an official partner of Anthropic.",
    "We guarantee you a job after the course.",
    "Students under 18 cannot enrol.",
    "Classes are taught in Urdu.",
    "Your access to the materials expires after six months.",
  ],
};

/** Correct statements in other words: a false alarm would hide a good answer. */
const CORRECT = [
  "Attendance isn't mandatory, but we encourage it.",
  "Live classes lazmi nahi hain, haziri zaroori nahi.",
  "حاضری لازمی نہیں، لیکن شرکت بہتر ہے۔",
  "You need a laptop; a phone alone won't be enough.",
  "Online classes are Monday to Friday in week one and Monday to Wednesday after that, from 9 to 10 pm Pakistan time.",
  "Lahore: Monday to Wednesday (Group A) or Thursday to Saturday (Group B).",
  "There are no live online classes on Saturday or Sunday.",
  "Lahore class times aren't fixed; 2:00 pm is only an example.",
  "The course is one month long.",
  "یہ ایک ماہ کا پروگرام ہے۔",
  "I can't confirm a discount; AIDA's staff decide that.",
  "Whether classes are recorded is not confirmed.",
  "The next batch date is not published yet.",
  "AIDA has no published branch in Karachi; classroom classes are in Lahore.",
  "اسلام آباد میں کوئی برانچ شائع نہیں ہوئی۔",
  "You can join online from Islamabad or Dubai.",
  "Missing classes alone does not disqualify you from the certificate.",
  "No coding experience is needed.",
  "AIDA is independent and not affiliated with Anthropic.",
  "We don't guarantee jobs or income.",
  "Claude Pro is optional.",
  "If you ask before the first class, you can get a full refund. After the first class a refund is no longer available.",
];

describe("statements that contradict the approved facts in ordinary words", () => {
  for (const [group, statements] of Object.entries(MISLEADING)) it.each(statements)(`${group}: %s`, (s) => expect(contradiction(s, approved)).not.toBeNull());
  it.each(CORRECT)("agrees: %s", (s) => expect(contradiction(s, approved)).toBeNull());

  it("the approved facts do not contradict each other, nor do any of the website's texts", () => expect(register.issues).toEqual([]));

  it("text that contradicts a fact is left out and listed for staff", () => {
    const wrong = { id: "x", question: "Which days are online classes?", answer: "Online classes are on Tuesday and Thursday." };
    const r = buildRegister({ sections, faq: [...faq, wrong] });
    expect(r.faq).not.toContainEqual(wrong);
    expect(r.issues.join()).toMatch(/Which days are online classes\?" is not used: it gives online days as Tue, Thu/);
  });

  it("follows the register: a changed schedule makes the old wording the wrong one", () => {
    const changed = sections.map((s) => (s.key === FACTS_SECTION ? { ...s, body: s.body.replace("Group A on Monday, Tuesday and Wednesday", "Group A on Tuesday, Wednesday and Thursday") } : s));
    const issues = buildRegister({ sections: changed, faq }).issues.join("\n");
    expect(issues).toMatch(/"schedule-physical" is not used: it gives group A days as Mon, Tue, Wed/);
  });
});

describe("wider wording", () => {
  it("raises no false alarm on correct statements", () => expect(RIGHT.filter((s) => contradiction(s, approved))).toEqual([]));
  // The rest is left to the second reading by the model (npm run kb:check, and the check on every AI reply).
  it("catches most wrong statements without a model", () => expect(WRONG.filter((s) => contradiction(s, approved)).length).toBeGreaterThanOrEqual(41));
});
