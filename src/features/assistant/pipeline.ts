import { ENQUIRY_CATEGORIES, type EnquiryCategory } from "@/features/enquiries/categories";
import { contradiction, positionOf } from "./claims";
import { channelNote, type Channel } from "./channel";
import type { ChatTurn, Complete } from "./claude";
import { AssistantUnavailableError } from "./claude";
import { checkedValues, findProblem } from "./guard";
import { ANSWER_INSTRUCTIONS, CHECK_INSTRUCTIONS, evidenceBlock, MASTER_INSTRUCTIONS } from "./instructions";
import { inVisitorsLanguage, languageNote, type ReplyLanguage } from "./language";
import { withoutPagePointers } from "./page-pointers";
import { withoutPersonalDetails } from "./privacy";
import type { KnowledgeRecord, KnowledgeRegister } from "./register";
import { evidenceText, retrieve, wholeRegister, type Evidence } from "./retrieval";
import { detectSituation, needsCatchUp, relativeIsIll } from "./situations";
import { adultLearningConcern, isAdult } from "./understand";

/*
 * How one AI answer is made:
 *   find approved facts → write a reply that names the facts it uses → check it in code → check it against
 *   the evidence with a second, separate request → show it only if everything passes.
 * A reply that fails is written once more with the whole register and the reason; if that fails too, the
 * caller gives the ready-made approved answer. A check that cannot run counts as failed.
 */

const BASES = ["evidence", "unavailable", "conversation", "general"] as const;
type Basis = (typeof BASES)[number];

export const REPLY_SCHEMA = {
  type: "object",
  properties: {
    basis: { type: "string", enum: [...BASES] },
    evidence: { type: "array", items: { type: "string" }, description: "Names of the items the reply relies on." },
    reply: { type: "string", description: "The message shown to the visitor." },
    handover: { description: "The kind of staff help needed, or null when none is.", anyOf: [{ type: "string", enum: ENQUIRY_CATEGORIES.map((c) => c.value) }, { type: "null" }] },
  },
  required: ["basis", "evidence", "reply", "handover"],
  additionalProperties: false,
};
const CHECK_SCHEMA = {
  type: "object",
  properties: { problems: { type: "array", items: { type: "string" } } },
  required: ["problems"],
  additionalProperties: false,
};

export interface Draft {
  basis: Basis;
  evidence: string[];
  reply: string;
  handover: EnquiryCategory | null;
}

export function parseDraft(raw: unknown): Draft {
  const r = (raw ?? {}) as Record<string, unknown>;
  const reply = typeof r.reply === "string" ? r.reply.trim() : "";
  if (!reply) throw new AssistantUnavailableError("Empty response");
  const basis = BASES.find((b) => b === r.basis);
  if (!basis || !Array.isArray(r.evidence)) throw new AssistantUnavailableError("Incomplete response");
  const evidence = r.evidence.filter((x): x is string => typeof x === "string").map((x) => x.replace(/[[\]\s]/g, ""));
  return { basis, evidence: [...new Set(evidence)], reply, handover: ENQUIRY_CATEGORIES.find((c) => c.value === r.handover)?.value ?? null };
}

/** Where the visitor can go next, or that the matter is open, in the three languages. */
const NEXT_STEP = /reception|staff|720 ?4898|\/contact|ریسپشن|ریسیپشن|اسٹاف|عملہ|عملے/i;
const NOT_SETTLED = /\b(?:not|no|n't|nahi|nahin|abhi|cannot|depends?)\b|n't\b|نہیں|ابھی/i;

const TIME_IS_SET = /\b(?:times?|timings?)\b[^.]{0,40}\b(?:is|are) (?:set|fixed)\b|\b(?:cannot|can't|can not) be (?:changed|moved)\b|\bwaqt\b[^.]{0,20}\bmuqarrar\b|\btabdeel nahi\b|وقت[^۔]{0,20}مقرر|بدلا نہیں/i;
const TIME_IS_ARRANGED = /\barranged?\b|\bno (?:time|slot)\b[^.]{0,15}\bfixed\b|\bcan be discussed\b|\btay (?:hota|kiya|hoti)\b|طے (?:ہوتا|کیا|نہیں)/i;
const PAY_ON_PAGE = /\bpay (?:\w+ ){0,3}(?:on|at|via|through) \/pay\b|\/pay\b[^.]{0,25}\bto pay\b|\/pay (?:par|pe) (?:pay|ada|payment)|\/pay پر (?:ادا|ادائیگی|فیس)/i;
const ASKS = /[?؟]|\b(?:can|could|will|what|when|how|which|is there|kya|kab|kaise|kitni)\b|کیا|کب|کیسے|کتن/i;

const PATIENT_ADVICE = /\bdoctors?\b|\b(?:get|take|have|some|plenty of|please) (?:\w+ )?rest\b|\ba+ra+m\b|ڈاکٹر|آرام/i;
const FEE_WORD = String.raw`(?:fees?|price|cost|figure|amount|raqam|qeemat|فیس|قیمت|رقم)`;
/** Talk of another fee: an old one, a wrong one, or a change. There is one fee, and it is simply stated. */
const ANOTHER_FEE = new RegExp(
  [
    String.raw`\b(?:old|older|previous|earlier|former|outdated|past|original|other|different|that|purani|pichhli|pehle wali|pehli|doosri) ${FEE_WORD}\b`,
    String.raw`\b${FEE_WORD}\b[^.؟?۔]{0,40}\b(?:no longer|was|used to|changed?|revised|updated|increased|raised|gone up|outdated|incorrect|wrong|not (?:the )?(?:current|correct|right)|tabdeel|barh\w*|badal\w*|purani|ghalat|pehle)\b`,
    String.raw`\b(?:no longer|used to be)\b[^.]{0,40}\b${FEE_WORD}\b`,
    String.raw`(?:پرانی|پچھلی|پہلے والی|سابقہ|دوسری|وہ) (?:فیس|قیمت|رقم)|(?:فیس|قیمت|رقم)[^۔؟]{0,40}(?:تبدیل|بڑھ|بدل|پرانی|غلط|پہلے)`,
  ].join("|"),
  "i",
);
const PARENTS_CONSENT = /\b(?:guardians?|parental|parents?|under(?: the age of)? 18|sarparast|waldain|18 saal se kam)\b|سرپرست|والدین|18 سال سے کم/i;
const WELCOMES_BEGINNERS = /\bbeginners?\b|\bno (?:\S+ ){0,8}experience\b|\bnaye (?:log|student|seekhne)|\btaj(?:u)?rb\w*|ابتدائی|نئے|تجرب/i;
const ASKS_IF_FEE_CHANGED = new RegExp(String.raw`${FEE_WORD}.{0,40}(?:chang|increas|revis|updat|before|earlier|badal|tabdeel|barh|pehle|بدل|تبدیل|بڑھ|پہلے)|(?:old|previous|earlier|purani|پرانی) ${FEE_WORD}`, "i");

/** What a true reply may still lack: the one thing the visitor needs from it. */
function incomplete(draft: Draft, message: string, fee: KnowledgeRecord | undefined): string | null {
  const { reply, evidence } = draft;
  if (detectSituation(message) === "bereavement" && !ASKS.test(message) && !needsCatchUp(message) && draft.basis !== "conversation") {
    return "they told you about a death and asked nothing: give only condolences, with no course information and no form";
  }
  if (evidence.includes("online-schedule") && TIME_IS_SET.test(reply) && !/[0-9۰-۹]/.test(reply)) return "it says the online time is set without saying what the time is";
  if (evidence.includes("lahore-schedule") && !evidence.includes("online-schedule") && TIME_IS_ARRANGED.test(reply) && !NEXT_STEP.test(reply) && !/Group|گروپ/.test(reply)) {
    return "it says the Lahore time is arranged without saying that AIDA Reception arranges it";
  }
  if (relativeIsIll(message) && PATIENT_ADVICE.test(reply)) {
    return "a relative is ill, not the visitor: wish the relative well and the family strength, without telling the visitor to rest or to follow a doctor";
  }
  if (needsCatchUp(message) && !/portal|پورٹل/i.test(reply)) {
    return "they are ill or cannot attend a class: after the kind words, tell them that they can catch up with the lessons, notes and exercises in the Student Portal (missed-classes)";
  }
  if (isAdult(message) || adultLearningConcern(message)) {
    if (PARENTS_CONSENT.test(reply)) return "the visitor is an adult: leave out the rule about parents, guardians and students under 18";
    if (adultLearningConcern(message) && !WELCOMES_BEGINNERS.test(reply)) return "an adult is unsure about learning this: reassure them that the programme is for absolute beginners and needs no earlier experience (beginners)";
  }
  if (fee && evidence.includes("fee")) {
    const published = checkedValues(fee.text);
    const other = [...checkedValues(message)].some((v) => v.startsWith("amount ") && !published.has(v));
    const states = [...checkedValues(reply)].some((v) => v.startsWith("amount ") && published.has(v));
    if (other && !states) return "the visitor named a different fee: simply state the published fee";
    if ((other || ASKS_IF_FEE_CHANGED.test(message)) && ANOTHER_FEE.test(reply)) return "simply state the published fee: do not mention another figure, call it old or wrong, or say that the fee was changed";
  }
  if (PAY_ON_PAGE.test(reply)) return "the course fee is not paid on a page: staff send the payment details once the batch is agreed";
  return null;
}

/** Rules on a draft that do not depend on the model. The reason it may not be shown, or null. */
export function checkDraft(draft: Draft, evidence: Evidence, register: KnowledgeRegister, visitor: string[]): string | null {
  const supplied = new Map(evidence.records.map((r) => [r.id, r]));
  const unknown = draft.evidence.find((id) => !supplied.has(id));
  if (unknown) return `it relies on "${unknown}", which is not in the evidence`;
  const cited = draft.evidence.map((id) => supplied.get(id)!);
  if (draft.basis === "evidence" && !cited.length) return "it states facts without naming the evidence";
  if (draft.basis === "unavailable" && !NEXT_STEP.test(draft.reply)) return "it does not point to AIDA Reception";
  const open = cited.find((r) => r.status !== "approved");
  if (open && !NEXT_STEP.test(draft.reply) && !NOT_SETTLED.test(draft.reply)) return `it presents "${open.title}" as settled`;
  // Figures, dates, times, contact details and pages must stand in the cited evidence itself.
  const contact = register.records.filter((r) => r.id === "contact");
  const retired = register.records.flatMap((r) => r.retired);
  const problem = findProblem(draft.reply, { knowledge: evidenceText([...cited, ...contact]), visitor, retired });
  if (problem) return problem;
  // Ordinary words can contradict a fact as well: days, place, length, conditions, commitments.
  const against = contradiction(draft.reply, positionOf(register.records));
  return against ? `it contradicts the approved facts: ${against}` : incomplete(draft, visitor.at(-1) ?? "", register.records.find((r) => r.id === "fee"));
}

const MENTIONS_FORM = /\b(?:form|request)\b.{0,15}\bbelow\b|\bbelow\b.{0,12}\bform\b|\bneeche\b.{0,30}\bform\b|نیچے.{0,25}فارم/i;

/** The staff form is for matters staff must handle, not for every explanation of a rule. */
function formFor(draft: Draft, cited: KnowledgeRecord[]): EnquiryCategory | null {
  // A reply that points to the form must come with it.
  if (MENTIONS_FORM.test(draft.reply)) return draft.handover ?? cited.find((r) => r.handover)?.handover ?? "OTHER";
  return draft.handover && cited.some((r) => r.staffDecide) ? draft.handover : null;
}

export interface Trace {
  basis?: Basis;
  /** Names of the facts the shown reply relies on. */
  evidence: string[];
  /** The whole register was needed. */
  wide: boolean;
  /** 1, or 2 when the first draft was rejected or the evidence was too narrow. */
  drafts: number;
  /** Why earlier drafts were not used. */
  rejected: string[];
}

export type Grounded = { ok: true; reply: string; handover: EnquiryCategory | null; trace: Trace } | { ok: false; reason: string; draft: string; trace: Trace };

/** The longest a visitor waits, and the least time worth starting a second draft with. */
const TOTAL_MS = 30_000;
const SECOND_DRAFT_MS = 9_000;

/** Drops the visitor's own question when the model repeats it before answering. */
const withoutEcho = (reply: string, message: string) => (reply.startsWith(message) && reply.length > message.length ? reply.slice(message.length).trim() : reply);

export async function groundedReply({ message, previousUserMessages, history, register, complete, channel, lang, totalMs = TOTAL_MS }: {
  message: string;
  previousUserMessages: string[];
  /** The recent conversation, ending with this message. */
  history: ChatTurn[];
  register: KnowledgeRegister;
  complete: Complete;
  channel?: Channel;
  lang: ReplyLanguage;
  totalMs?: number;
}): Promise<Grounded> {
  const deadline = Date.now() + totalMs;
  const visitor = [...previousUserMessages, message];
  const messages = history.map((t) => ({ role: t.role, content: t.role === "user" ? withoutPersonalDetails(t.content) : t.content }));
  const trace: Trace = { evidence: [], wide: false, drafts: 0, rejected: [] };
  let evidence = retrieve(message, previousUserMessages, register);
  let rejected = "";

  for (;;) {
    trace.drafts++;
    trace.wide = evidence.wide;
    const draft = parseDraft(
      await complete({
        name: "reply",
        schema: REPLY_SCHEMA,
        instructions: `${MASTER_INSTRUCTIONS}\n\n${ANSWER_INSTRUCTIONS}`,
        context: `${evidenceBlock(evidence, register, lang)}${rejected ? `Your previous draft was not sent, because: ${rejected}. Write a new reply without that problem.\n\n` : ""}${channelNote(channel)}${languageNote(visitor)}`,
        messages,
        waitMs: deadline - Date.now(),
      }),
    );
    const { reply, ok } = inVisitorsLanguage(withoutEcho(draft.reply, message), lang);
    draft.reply = withoutPagePointers(reply, message);
    const mayRetry = trace.drafts === 1 && deadline - Date.now() > SECOND_DRAFT_MS;

    let problem = ok ? checkDraft(draft, evidence, register, visitor) : "not in the visitor's language";
    // "Not available" is only true once the whole register has been searched.
    if (!problem && draft.basis === "unavailable" && !evidence.wide && mayRetry) {
      trace.rejected.push("evidence too narrow");
      evidence = wholeRegister(message, register, evidence.answers);
      continue;
    }
    if (!problem) problem = await unsupported(draft, evidence, messages, complete, deadline - Date.now());
    if (!problem) {
      const cited = evidence.records.filter((r) => draft.evidence.includes(r.id));
      return { ok: true, reply: draft.reply, handover: formFor(draft, cited), trace: { ...trace, basis: draft.basis, evidence: draft.evidence } };
    }
    trace.rejected.push(problem);
    if (!mayRetry) return { ok: false, reason: problem, draft: draft.reply, trace };
    rejected = problem;
    evidence = wholeRegister(message, register, evidence.answers);
  }
}

/** A second reader compares the reply with the evidence: this catches invented statements that contain no figure. */
async function unsupported(draft: Draft, evidence: Evidence, messages: ChatTurn[], complete: Complete, waitMs: number): Promise<string | null> {
  const recent = messages.slice(-5).map((t) => `${t.role === "user" ? "Visitor" : "Assistant"}: ${t.content}`).join("\n");
  const raw = await complete({
    name: "check",
    schema: CHECK_SCHEMA,
    instructions: CHECK_INSTRUCTIONS,
    context: "",
    messages: [{ role: "user", content: `<evidence>\n${evidenceText(evidence.records)}\n</evidence>\n\n<conversation>\n${recent}\n</conversation>\n\n<reply>\n${draft.reply}\n</reply>${draft.handover ? "\n\nA form to AIDA's staff is shown below the reply." : ""}` }],
    waitMs,
  });
  const problems = (raw as { problems?: unknown } | null)?.problems;
  if (!Array.isArray(problems)) throw new AssistantUnavailableError("The check gave no result");
  const found = problems.filter((p): p is string => typeof p === "string" && p.trim() !== "");
  return found.length ? `not supported: ${found.join("; ").slice(0, 300)}` : null;
}
