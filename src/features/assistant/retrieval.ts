import { normalise } from "./language";
import { tokens } from "./offline";
import type { KnowledgeRecord, KnowledgeRegister } from "./register";
import { understand } from "./understand";

/*
 * Finds the approved facts for a message.
 *
 * 1. The question is recognised together with the conversation (understand.ts) and leads to the records it depends on.
 * 2. A weighted word search over every record, with the words visitors use in all three languages, adds related ones.
 * 3. When the question is not recognised, nothing is guessed: the whole register is used. It is small (about 3,000 tokens).
 *    The pipeline also widens to the whole register when the model reports that the evidence is not enough.
 */

export interface Evidence {
  records: KnowledgeRecord[];
  /** True when this is the whole register, so "not here" really means AIDA has not published it. */
  wide: boolean;
  /** Names of the ready-made answers to the recognised questions: reviewed wording in all three languages. */
  answers: string[];
}

const words = (t: string) => new Set([...tokens(t), ...normalise(t).split(" ").filter((w) => /[\u0600-\u06ff]/.test(w) && w.length > 2)]);

/** Records that share the most telling words with the text, best first. */
export function searchRecords(text: string, records: KnowledgeRecord[], limit: number, minimum = 0): KnowledgeRecord[] {
  const query = words(text);
  if (!query.size || !records.length) return [];
  const index = records.map((r) => ({ r, key: words(`${r.id.replace(/-/g, " ")} ${r.title} ${r.also}`), body: words(r.text) }));
  const weight = (w: string) => Math.log(1 + records.length / (1 + index.filter((x) => x.key.has(w) || x.body.has(w)).length));
  return index
    .map(({ r, key, body }) => ({ r, score: [...query].reduce((s, w) => s + (key.has(w) ? 2 : body.has(w) ? 1 : 0) * weight(w), 0) }))
    .filter((x) => x.score > minimum)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.r);
}

const unique = (records: KnowledgeRecord[]) => [...new Map(records.map((r) => [r.id, r])).values()];
const always = (register: KnowledgeRegister) => register.records.filter((r) => r.id === "contact" || r.id === "staff-matters");

export function retrieve(message: string, previousUserMessages: string[], register: KnowledgeRegister): Evidence {
  const { questions, followUp } = understand(message, previousUserMessages);
  const names = questions.map((q) => (q === "seat" ? "secure-seat" : q));
  const direct = register.records.filter((r) => r.answers.some((a) => names.includes(a)));
  if (!direct.length) return wholeRegister(message, register);
  const answers = names.filter((n) => register.answers.has(n));
  const about = followUp ? [...previousUserMessages.slice(-2), message].join("\n") : message;
  return { records: unique([...direct, ...searchRecords(about, register.records, 5), ...searchRecords(message, register.background, 2, 6), ...always(register)]), wide: false, answers };
}

export function wholeRegister(message: string, register: KnowledgeRegister, answers: string[] = []): Evidence {
  return { records: unique([...register.records, ...searchRecords(message, register.background, 3, 6)]), wide: true, answers };
}

/** The evidence as the model and the checker read it. */
export const evidenceText = (records: KnowledgeRecord[]) =>
  records
    .map((r) => {
      const marks = [r.kind, r.status === "missing" ? "NOT PUBLISHED" : r.status === "awaiting" ? "NOT CONFIRMED" : "", r.staffDecide ? "STAFF DECIDE" : ""].filter(Boolean).join(", ");
      return `[${r.id}] ${r.title} (${marks})\n${r.text}${r.limits ? `\nLimits: ${r.limits}` : ""}`;
    })
    .join("\n\n");
