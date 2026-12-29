import { ENQUIRY_CATEGORIES, type EnquiryCategory } from "@/features/enquiries/categories";
import type { ReplyLanguage } from "./language";

/*
 * The approved short answers, one per question, kept in the knowledge base (sections whose key
 * starts with "answers-") so staff can edit them in Admin → Knowledge base. Format of each:
 *
 *   ### name
 *   link: /page#section      (optional)
 *   handover: OTHER          (optional: offer the form that reaches staff)
 *   en: …
 *   roman: …
 *   urdu: …
 */

export const ANSWER_SECTION = /^answers-/;

export interface ApprovedAnswer {
  text: Partial<Record<ReplyLanguage, string>> & { en: string };
  link?: string;
  handover?: EnquiryCategory;
}

export function parseAnswers(body: string): Map<string, ApprovedAnswer> {
  const answers = new Map<string, ApprovedAnswer>();
  for (const block of body.replace(/\r\n/g, "\n").split(/^### +/m).slice(1)) {
    const [name, ...lines] = block.split("\n");
    const fields: Record<string, string> = {};
    for (const line of lines) {
      const m = line.match(/^(en|roman|urdu|link|handover):\s*(.+)$/);
      if (m) fields[m[1]] = m[2].trim();
    }
    // An entry without its English answer is ignored rather than shown half-finished.
    if (!fields.en) continue;
    answers.set(name.trim(), {
      text: { en: fields.en, roman: fields.roman, urdu: fields.urdu },
      link: fields.link,
      handover: ENQUIRY_CATEGORIES.find((c) => c.value === fields.handover)?.value,
    });
  }
  return answers;
}

export function approvedAnswers(sections: Array<{ key: string; body?: string }>): Map<string, ApprovedAnswer> {
  return new Map(sections.filter((s) => ANSWER_SECTION.test(s.key)).flatMap((s) => [...parseAnswers(s.body ?? "")]));
}
