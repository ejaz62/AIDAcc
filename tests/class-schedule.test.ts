import fs from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CLASS_SCHEDULE, LAHORE_CLASSES, ONLINE_CLASSES } from "@/content/class-schedule";
import { landingPages } from "@/content/landing-pages";
import { PROGRAMME_FACTS, PROGRAMME_SLUG } from "@/content/programme-facts";
import { offlineReply } from "@/features/assistant/offline";
import { CourseView } from "@/features/portal/course-view";
import { parseFaqPairs, parseKnowledgeFile } from "@/features/knowledge/knowledge";
import { OUTDATED_FACTS } from "@/features/knowledge/publish-policies";

const dir = path.resolve("knowledge/aida");
const sections = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort().map((f) => parseKnowledgeFile(fs.readFileSync(path.join(dir, f), "utf8")));
const faq = parseFaqPairs(sections.find((s) => s.key === "faq")!.body).map((p, i) => ({ id: String(i), ...p }));
const schedule = sections.find((s) => s.key === "schedule")!;
const ask = (q: string) => offlineReply(q, { faq, sections });

const EN = ["Monday to Friday in the first week", "Monday to Wednesday from the second week", "9:00 pm to 10:00 pm Pakistan time", "Group A on Monday, Tuesday and Wednesday", "Group B on Thursday, Friday and Saturday", "arranged to suit students"];
const ROMAN = ["pehle hafte Monday se Friday", "doosre hafte se Monday se Wednesday", "raat 9:00 se 10:00 baje", "Group A Monday, Tuesday aur Wednesday", "Group B Thursday, Friday aur Saturday", "students ki sahoolat"];
const URDU = ["پہلے ہفتے پیر سے جمعہ", "دوسرے ہفتے سے پیر سے بدھ", "رات 9:00 سے 10:00", "گروپ A پیر، منگل اور بدھ", "گروپ B جمعرات، جمعہ اور ہفتہ", "طلبہ کی سہولت"];

describe("approved class schedule", () => {
  it.each([
    ["What are the class timings?", EN], ["When are the online classes?", EN], ["online class timing?", EN], ["What days are online classes?", EN],
    ["How many online classes per week?", EN], ["When are classes in Lahore?", EN], ["What is Group A?", EN], ["Are there weekend classes?", EN],
    ["What do we do from Thursday to Sunday?", EN], ["Online class kis waqt hoti hai?", ROMAN], ["Lahore mein class ka time kya hai?", ROMAN],
    ["Physical classes kin dino mein hoti hain?", ROMAN], ["Group B ki classes kab hain?", ROMAN], ["آن لائن کلاس کا وقت کیا ہے؟", URDU], ["لاہور میں کلاس کے اوقات کیا ہیں؟", URDU],
  ])("the website assistant answers: %s", (q, facts) => {
    const r = ask(q);
    for (const f of facts) expect(r).toContain(f);
  });

  it("does not add the schedule to unrelated questions", () => {
    for (const q of ["Good evening, what is the fee?", "What is the physical class fee?", "Is there a WhatsApp group?"]) expect(ask(q)).not.toContain("Group A");
  });

  it("the short sentences, the panel and the knowledge file state the same facts", () => {
    const panel = JSON.stringify(CLASS_SCHEDULE);
    for (const f of ["Monday to Friday", "Monday to Wednesday", "9:00 pm to 10:00 pm", "Thursday to Sunday"]) for (const text of [panel, ONLINE_CLASSES, schedule.body]) expect(text).toContain(f);
    for (const f of ["Monday, Tuesday and Wednesday", "Thursday, Friday and Saturday", "bout one hour or slightly longer"]) for (const text of [panel, LAHORE_CLASSES, schedule.body]) expect(text).toContain(f);
  });

  it("Lahore times are always given as examples, never as confirmed", () => {
    expect(CLASS_SCHEDULE.lahore.rows.find(([l]) => l === "Class time")![1]).toMatch(/not fixed yet.*Possible.*examples, not confirmed times/);
    expect(schedule.body).toMatch(/not fixed yet.*Possible.*examples, not confirmed times/);
    const slot = faq.find((f) => f.answer.includes("3:30"))!;
    expect(slot.answer).toMatch(/Possible.*examples, not confirmed times/);
  });

  it("the student portal course page shows both schedules, and only for this programme", () => {
    const page = (slug: string) =>
      renderToStaticMarkup(createElement(CourseView, {
        course: { ...PROGRAMME_FACTS, studyFormat: null, slug },
        content: { modules: [], looseMaterials: [], announcements: [], batches: [] },
        links: { course: "/c", lesson: (id: string) => id, material: (id: string) => id },
      }));
    const own = page(PROGRAMME_SLUG);
    for (const [label, value] of [...CLASS_SCHEDULE.online.rows, ...CLASS_SCHEDULE.lahore.rows]) {
      expect(own).toContain(label);
      expect(own).toContain(value);
    }
    expect(own).toContain("AIDA staff will confirm your batch start date");
    expect(page("another-course")).not.toContain("Group A");
  });

  it("pages for overseas visitors give the online schedule only", () => {
    const overseas = landingPages.filter((p) => p.onlineOnly);
    expect(overseas.map((p) => p.slug).sort()).toEqual(["ai-course-for-overseas-pakistanis", "ai-course-saudi-arabia"]);
    for (const p of overseas) expect(JSON.stringify(p.faq)).toMatch(/When are the online classes/);
  });

  it("the old two-day wording is recognised as outdated, and the new wording is not", () => {
    for (const t of ["two fixed weekdays each week", "two days per week", "two classes per week", "ہر ہفتے دو مقررہ دنوں میں"]) expect(t).toMatch(OUTDATED_FACTS);
    for (const t of [ONLINE_CLASSES, LAHORE_CLASSES, schedule.body, PROGRAMME_FACTS.studyFormat]) expect(t).not.toMatch(OUTDATED_FACTS);
  });
});
