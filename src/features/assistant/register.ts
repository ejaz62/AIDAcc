import { ENQUIRY_CATEGORIES, type EnquiryCategory } from "@/features/enquiries/categories";
import type { PublicFaq } from "@/features/faq/faq";
import type { PublicProgramme } from "@/features/content/programmes";
import { ANSWER_SECTION, parseAnswers, type ApprovedAnswer } from "./answers";
import { contradiction, positionOf, selfContradictions } from "./claims";
import { checkedValues } from "./guard";
import type { KnowledgeSnippet } from "./offline";

/*
 * Aira's authoritative knowledge: the "facts" section of the knowledge base (knowledge/aida/00-facts.md,
 * edited in Admin → Knowledge base). It states each fact, policy and procedure once, and names what is
 * missing or awaiting a decision.
 *
 * Everything else ranks below it: the ready-made answers, the published FAQ, website pages and other
 * programmes. Text that disagrees with the register, or uses wording it has retired, is not used, and
 * is listed for staff under Admin → Assistant.
 */

export const FACTS_SECTION = "facts";
export const RECORD_KINDS = ["fact", "policy", "procedure", "gap"] as const;
export type RecordKind = (typeof RECORD_KINDS)[number];
export type RecordStatus = "approved" | "missing" | "awaiting";

export interface KnowledgeRecord {
  id: string;
  kind: RecordKind | "background";
  title: string;
  status: RecordStatus;
  /** True when only AIDA staff may decide the matter: Aira explains and refers, never agrees. */
  staffDecide: boolean;
  handover?: EnquiryCategory;
  text: string;
  /** What Aira must not claim. */
  limits?: string;
  /** Other words visitors use, in English, Roman Urdu and Urdu. For searching only. */
  also: string;
  /** Ready-made answers ("fee") and page answers ("section:contact") that depend on this record. */
  answers: string[];
  /** Earlier wording that must no longer be used. */
  retired: string[];
}

export interface KnowledgeRegister {
  /** The authority. */
  records: KnowledgeRecord[];
  /** Published FAQ, page and programme text that agrees with it; found by searching, never sent whole. */
  background: KnowledgeRecord[];
  /** Ready-made answers by name; one that disagrees with the register has been replaced by the register's own text. */
  answers: Map<string, ApprovedAnswer>;
  /** Published FAQ entries that agree with the register. */
  faq: PublicFaq[];
  /** Knowledge sections whose short answer agrees with the register. */
  sections: KnowledgeSnippet[];
  /** For staff: mistakes in the register and text that was left out because it disagrees. */
  issues: string[];
}

export interface RegisterSources {
  sections: KnowledgeSnippet[];
  faq: PublicFaq[];
  programmes?: PublicProgramme[];
  now?: Date;
}

const list = (v: string | undefined, by: RegExp) => (v ?? "").split(by).map((x) => x.trim()).filter(Boolean);

export function parseRecords(body: string, now = new Date()): { records: KnowledgeRecord[]; issues: string[] } {
  const records: KnowledgeRecord[] = [];
  const issues: string[] = [];
  for (const block of body.replace(/\r\n/g, "\n").split(/^### +/m).slice(1)) {
    const [first, ...lines] = block.split("\n");
    const id = first.trim();
    const f: Record<string, string> = {};
    for (const line of lines) {
      const m = line.match(/^(kind|title|status|decides|handover|also|answers|retired|until|text|limits):\s*(.+)$/);
      if (m) f[m[1]] = m[2].trim();
      else if (line.trim()) issues.push(`"${id}": this line is not understood: ${line.trim().slice(0, 60)}`);
    }
    const bad = (why: string) => void issues.push(`"${id}" is not used: ${why}`);
    if (!/^[a-z0-9-]{2,40}$/.test(id)) bad("its name may only have small letters, numbers and hyphens");
    else if (records.some((r) => r.id === id)) bad("the same name is used twice");
    else if (!f.title || !f.text) bad("it needs a title and a text");
    else if (!RECORD_KINDS.includes(f.kind as RecordKind)) bad(`kind must be one of ${RECORD_KINDS.join(", ")}`);
    else if (f.status && !["approved", "missing", "awaiting"].includes(f.status)) bad("status must be approved, missing or awaiting");
    else if (f.until && Number.isNaN(Date.parse(f.until))) bad('"until" must be a date such as 2027-01-31');
    else if (f.handover && !ENQUIRY_CATEGORIES.some((c) => c.value === f.handover)) bad(`unknown handover ${f.handover}`);
    else {
      const ended = f.until && Date.parse(f.until) + 86_400_000 <= now.getTime();
      if (ended) issues.push(`"${id}" ended on ${f.until}: Aira now says this is not confirmed. Please update it.`);
      records.push({
        id,
        kind: f.kind as RecordKind,
        title: f.title,
        status: ended ? "awaiting" : ((f.status as RecordStatus | undefined) ?? "approved"),
        staffDecide: f.decides === "staff",
        handover: ENQUIRY_CATEGORIES.find((c) => c.value === f.handover)?.value,
        text: ended ? `The earlier information about this has expired and is being updated. AIDA Reception can confirm it.` : f.text,
        limits: f.limits,
        also: f.also ?? "",
        answers: list(f.answers, /,/),
        retired: list(f.retired, /\|/),
      });
    }
  }
  return { records, issues };
}

const plainText = (t: string) => t.replace(/\*\*|^[-*>#|]+ ?|\[([^\]]+)\]\([^)]*\)/gm, "$1").replace(/\s+/g, " ").trim();
const background = (id: string, title: string, text: string): KnowledgeRecord => ({ id, kind: "background", title, status: "approved", staffDecide: false, text, also: "", answers: [], retired: [] });

/** Everything Aira may use, in order of authority, with disagreements removed. */
export function buildRegister({ sections, faq, programmes = [], now }: RegisterSources): KnowledgeRegister {
  const approved = new Map(sections.filter((s) => ANSWER_SECTION.test(s.key)).flatMap((s) => [...parseAnswers(s.body ?? "")]));
  const facts = sections.find((s) => s.key === FACTS_SECTION);
  const { records, issues } = parseRecords(facts?.body ?? "", now);

  // Before the register has been imported, the ready-made answers themselves are the authority.
  if (!records.length) {
    issues.push("The approved facts register is empty or missing, so the ready-made answers are used on their own.");
    for (const [name, a] of approved) records.push({ ...background(name, name.replace(/-/g, " "), `${a.text.en}${a.link ? ` Page: ${a.link}` : ""}`), kind: "fact", handover: a.handover, staffDecide: Boolean(a.handover), answers: [name] });
    const contact = sections.find((s) => s.key === "contact");
    if (contact?.summary) records.push({ ...background("contact", contact.title, contact.summary), kind: "fact", answers: ["section:contact"] });
    return { records, background: [], answers: approved, faq, sections, issues };
  }

  const retired = records.flatMap((r) => r.retired);
  const position = positionOf(records);
  for (const label of selfContradictions(position)) issues.push(`The approved facts contradict each other on whether ${label}.`);
  const everything = checkedValues(records.map((r) => r.text).join("\n"));
  /** What in this text the register does not support, or null when they agree. */
  const disagreement = (text: string, allowed: Set<string>): string | null => {
    const old = retired.find((p) => text.toLowerCase().includes(p.toLowerCase()));
    if (old) return `old wording "${old}"`;
    const value = [...checkedValues(text)].find((v) => !allowed.has(v));
    return value ? `${value} is not in the approved facts` : contradiction(text, position);
  };

  const contact = records.find((r) => r.id === "contact")?.text ?? "";
  const answers = new Map<string, ApprovedAnswer>();
  for (const [name, a] of approved) {
    const own = records.filter((r) => r.answers.includes(name));
    if (!own.length) issues.push(`Ready-made answer "${name}" is not linked to any approved fact.`);
    const allowed = checkedValues([contact, ...(own.length ? own : records).map((r) => r.text)].join("\n"));
    // An unlinked or expired subject has no fact to stand on: use the register's wording.
    const why = Object.values(a.text).map((t) => disagreement(t, allowed)).find(Boolean) ?? (own.some((r) => r.text.startsWith("The earlier information")) ? "the approved fact has expired" : null);
    if (!why) {
      answers.set(name, a);
      continue;
    }
    issues.push(`Ready-made answer "${name}" is not used: ${why}.`);
    if (own.length) answers.set(name, { text: { en: own.map((r) => r.text.replace(/ Page: \S+$/, "")).join(" ") }, link: a.link, handover: a.handover });
  }

  const agreeing = <T,>(label: string, text: string, item: T): T[] => {
    const why = disagreement(text, everything);
    if (why) issues.push(`${label} is not used: ${why}.`);
    return why ? [] : [item];
  };
  const goodFaq = faq.flatMap((f) => agreeing(`FAQ "${f.question}"`, `${f.question}\n${f.answer}`, f));
  const goodSections = sections.flatMap((s) => (s.key === FACTS_SECTION || ANSWER_SECTION.test(s.key) ? [s] : agreeing(`Short answer of "${s.title}"`, [s.summary, s.summaryRoman, s.summaryUrdu].join("\n"), s)));
  const pages = sections
    .filter((s) => s.key !== FACTS_SECTION && s.key !== "faq" && !ANSWER_SECTION.test(s.key))
    .flatMap((s) =>
      (s.body ?? "").split(/^## +/m).flatMap((part, i) => {
        const heading = i ? part.split("\n")[0].trim() : "";
        const text = plainText(i ? part.slice(part.indexOf("\n")) : part);
        const title = heading ? `${s.title}: ${heading}` : s.title;
        return text.length < 20 ? [] : agreeing(`Page text "${title}"`, text, background(`page-${s.key}-${i}`, title, `${text.slice(0, 700)} Page: ${s.page}`));
      }),
    );
  const others = programmes.flatMap((p) => {
    const text = [p.summary, p.overview, p.audience, p.duration && `Duration: ${p.duration}`, p.studyFormat && `Format: ${p.studyFormat}`, p.entryRequirements && `Requirements: ${p.entryRequirements}`, p.fees && `Fees: ${p.fees}`].filter(Boolean).join(" ");
    return agreeing(`Programme "${p.title}"`, text, background(`programme-${p.slug}`, p.title, `${text} Page: /programmes/${p.slug}`));
  });
  return { records, background: [...goodFaq.map((f) => background(`faq-${f.id}`, f.question, f.answer)), ...pages, ...others], answers, faq: goodFaq, sections: goodSections, issues };
}
