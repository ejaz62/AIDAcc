import type { PrismaClient } from "@/generated/prisma/client";
import { answerText, CONTACT_FIELDS, OTHER, QUESTIONS, SOLUTIONS, type QuestionId, type StoredAnswers } from "./questions";
import { businessKey } from "./service";

/*
 * The AI Employee's sales side: staff ask about a prospective client. Only used behind the admin sign-in;
 * the public Ask AIDA chat has no access to these records.
 *
 * What the customer said and what AIDA thinks are kept apart by construction: "said" is always copied from
 * the database, and everything else comes from fixed rules and is labelled as AIDA's own view.
 */
type Service = Exclude<(typeof SOLUTIONS)[number], "Need advice" | "Other">;
export const SERVICES = SOLUTIONS.filter((s): s is Service => s !== "Need advice" && s !== OTHER);

/** Which services help with a stated challenge. */
const HELPS: Record<string, Service[]> = {
  "Too many enquiries": ["AI Customer Service Employee", "WhatsApp AI Assistant"],
  "Slow customer response": ["WhatsApp AI Assistant", "AI Customer Service Employee"],
  "Missing potential leads": ["AI Sales Employee"],
  "High operating costs": ["Business Automation"],
  "Low sales conversion": ["AI Sales Employee"],
  "Poor online presence": ["AI Website", "AI Marketing"],
  "Repetitive tasks": ["Business Automation"],
  "Poor follow-up": ["AI Sales Employee"],
};
const PACE: Record<string, string> = {
  Immediately: "They answered “Immediately”, so contact them today.",
  "Within 1–2 weeks": "They want to start within 1–2 weeks, so contact them within a day.",
  "Within one month": "They want to start within one month, so contact them this week.",
  "Within 3 months": "They are planning within 3 months: a first conversation now, then a regular check-in.",
  "Just exploring": "They are just exploring, so share useful information first and do not press for a decision.",
};
const DECIDES = ["Business owner", "CEO / Managing Director", "Director / Partner", "Authorised decision-maker"];

export interface SuggestedService {
  name: Service;
  /** True only when the customer ticked it. */
  chosen: boolean;
  why: string;
}
export interface Brief {
  recommendation: string;
  services: SuggestedService[];
  followUps: string[];
  /** Things the questionnaire does not tell us, so that nobody assumes them. */
  notKnown: string[];
}

/** AIDA's view of a customer, worked out from the answers by fixed rules. */
export function buildBrief(a: StoredAnswers): Brief {
  const helped = (s: Service) => a.challenges.filter((c) => HELPS[c]?.includes(s));
  const quote = (items: string[]) => items.map((c) => `“${c}”`).join(" and ");
  const chosen = SERVICES.filter((s) => a.solutions.includes(s)).map((name): SuggestedService => {
    const for_ = helped(name);
    return { name, chosen: true, why: for_.length ? `Chosen by the customer. It also fits their challenge ${quote(for_)}.` : "Chosen by the customer." };
  });
  const extra = SERVICES.filter((s) => !a.solutions.includes(s) && helped(s).length).map((name): SuggestedService => ({ name, chosen: false, why: `Not chosen by the customer. AIDA suggests it because of ${quote(helped(name))}.` }));
  // The services that answer most of the stated challenges come first; ideas of our own are kept to three.
  const byFit = (x: SuggestedService, y: SuggestedService) => helped(y.name).length - helped(x.name).length;
  const services = [...chosen.sort(byFit), ...extra.sort(byFit).slice(0, 3)];

  const first = services[0];
  const recommendation = !first
    ? "The answers do not point to one service yet. Start with a short conversation about what takes most of their time."
    : `Start the conversation with ${first.name}. ${first.why} ${services.length > 1 ? "Keep the other services for later, unless the customer raises them." : ""}`.trim();

  const followUps = [PACE[a.timeframe] ?? "Agree a time for the next conversation."];
  const main = a.challenges.find((c) => c !== OTHER);
  if (main) followUps.push(`Ask for a recent example of “${main}”, and what it costs them.`);
  if (a.challengeOther) followUps.push(`Ask them to explain the challenge they wrote: “${a.challengeOther}”.`);
  if (a.solutions.includes("Need advice")) followUps.push("They asked for advice: explain one or two services in plain words before offering a price.");
  if (a.dailyEnquiries === "Not sure") followUps.push("They are not sure how many enquiries they receive: offer to count one week together.");
  if (!a.roles.some((r) => DECIDES.includes(r))) followUps.push("Ask politely who else takes part in the decision.");

  return { recommendation, services, followUps, notKnown: ["Budget", "Whether they have decided to buy"] };
}

// --- Questions from staff ------------------------------------------------------

const TOPICS: Array<[QuestionId, RegExp]> = [
  ["industries", /\b(industr\w*|sector|kind of business|type of business)\b/i],
  ["location", /\b(where|locat\w+|city|country|based)\b/i],
  ["platforms", /\b(platforms?|online|social|website|instagram|facebook|tiktok|linkedin)\b/i],
  ["enquiryHandling", /\b(handl\w+|who (?:answers|replies))\b/i],
  ["challenges", /\b(challeng\w*|problems?|struggl\w*|pain|difficult\w*|issues?)\b/i],
  ["solutions", /\b(solutions?|services?|interest\w*|want\w*|need\w*|ask\w* for)\b/i],
  ["dailyEnquiries", /\b(how many|volume|daily|per day|enquir\w+|inquir\w+)\b/i],
  ["timeframe", /\b(when|time ?frame|timeline|how soon|urgent|start|implement\w*)\b/i],
  ["roles", /\b(role|who is|position|decision|owner)\b/i],
];
const CONTACT = /\b(phone|mobile|contact|call|reach|e-?mail)\b/i;
const ADVICE = /\b(recommend\w*|suggest\w*|advi[cs]e|follow.?ups?|next steps?|offer|sell|pitch|propos\w*|approach|strateg\w*|summar\w*|brief|prepare|analy\w*|should|suitable|priorit\w*|best)\b/i;

/** The answers a question is about; all ten when it is a general one. */
export function topicsOf(question: string): QuestionId[] {
  const found = TOPICS.filter(([, re]) => re.test(question)).map(([id]) => id);
  return found.length ? found : QUESTIONS.map((q) => q.id);
}

export interface AdvisorReply {
  customer: { id: string; reference: string; businessName: string; others: number };
  said: Array<{ question: string; answer: string }>;
  /** AIDA's own view; null when the question was only about the answers. */
  view: string | null;
  followUps: string[];
}
export type AdvisorResult = { ok: true; reply: AdvisorReply } | { ok: false; error: string };

type Row = StoredAnswers & { id: string; reference: string };

/** Finds whom a question is about: a reference, a business name inside it, or "the latest". */
async function findCustomer(db: PrismaClient, question: string): Promise<{ row: Row; others: number } | null> {
  const reference = question.toUpperCase().match(/\bBQ-[2-9A-Z]{6}\b/)?.[0];
  if (reference) {
    const row = await db.businessQuestionnaire.findUnique({ where: { reference } });
    return row && { row, others: 0 };
  }
  // Names hold only letters, digits and spaces here, so they are safe inside LIKE.
  const words = ` ${businessKey(question)} `;
  const [match] = await db.$queryRaw<Array<{ key: string }>>`
    SELECT "businessNameKey" AS key FROM "business_questionnaires"
    WHERE ${words} LIKE '% ' || "businessNameKey" || ' %'
    ORDER BY length("businessNameKey") DESC LIMIT 1`;
  if (match) {
    const rows = await db.businessQuestionnaire.findMany({ where: { businessNameKey: match.key }, orderBy: { createdAt: "desc" }, take: 50 });
    return rows[0] ? { row: rows[0], others: rows.length - 1 } : null;
  }
  if (!/\b(latest|last|newest|most recent)\b/i.test(question)) return null;
  const row = await db.businessQuestionnaire.findFirst({ orderBy: { createdAt: "desc" } });
  return row && { row, others: 0 };
}

export async function askAdvisor(db: PrismaClient, rawQuestion: string, options: { customerId?: string | null }): Promise<AdvisorResult> {
  const question = rawQuestion.trim().slice(0, 500);
  if (question.length < 3) return { ok: false, error: "Please type a question." };
  const selected = options.customerId ? await db.businessQuestionnaire.findUnique({ where: { id: options.customerId } }) : null;
  if (options.customerId && !selected) return { ok: false, error: "This questionnaire no longer exists." };
  const found = selected ? { row: selected, others: 0 } : await findCustomer(db, question);
  if (!found) return { ok: false, error: "No customer with that name was found. Please write the business name as in the list, or its reference (BQ-…)." };

  const { row, others } = found;
  // Words in the business's own name must not steer the question ("Best Website Services").
  const plain = question.replace(new RegExp(row.businessName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ");
  const brief = buildBrief(row);
  const wantsAdvice = ADVICE.test(plain);
  const wantsContact = CONTACT.test(plain);
  const named = topicsOf(plain);
  const general = named.length === QUESTIONS.length;
  const ids = general ? (wantsContact && !wantsAdvice ? [] : named) : [...new Set<QuestionId>([...named, ...(wantsAdvice ? (["challenges", "solutions", "timeframe"] as const) : [])])];
  const said: Array<{ question: string; answer: string }> = ids.map((id) => ({ question: QUESTIONS.find((q) => q.id === id)!.text, answer: answerText(row, id) }));
  if (wantsContact || general) said.push(...CONTACT_FIELDS.flatMap((c) => (row[c.id] ? [{ question: c.short, answer: row[c.id]! }] : [])));

  const ideas = brief.services.filter((s) => !s.chosen).map((s) => `${s.name}: ${s.why}`);
  return {
    ok: true,
    reply: {
      customer: { id: row.id, reference: row.reference, businessName: row.businessName, others },
      said,
      view: wantsAdvice ? [brief.recommendation, ...ideas].join("\n") : null,
      followUps: wantsAdvice ? brief.followUps : [],
    },
  };
}
