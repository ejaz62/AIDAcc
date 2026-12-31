import type { KnowledgeRecord } from "./register";

/*
 * What a text claims, in ordinary words, compared with the approved facts.
 *
 * guard.ts compares figures. This compares meaning on the matters that would mislead a student: class days and
 * times by kind of class, length, place, attendance and certificate conditions, payment, requirements and
 * anything AIDA has not settled. The approved position is read from the register with the same patterns, never
 * written here, so changing a fact in the register changes what counts as a contradiction.
 *
 * It reads English, Roman Urdu and Urdu by pattern. It is not a full understanding of language: a claim in very
 * unusual words can pass, which is why AI replies also get a second reading by the model.
 */

const NEGATED = /\b(?:not|no|never|cannot|nor|neither|without|nahi|nahin|nahee|na|zaroorat nahi)\b|n't\b|نہیں|بغیر|نہ /i;
/** Says that the matter is open, or sends the visitor to staff. */
const LEFT_OPEN = /\b(?:confirm\w*|publish\w*|decided?|approv\w*|unconfirmed|tasdeeq|shaya|tay|reception|staff|ask|whether|depends?|promise|agree|wada)\b|تصدیق|وعدہ|شائع|طے|ریسپشن|ریسیپشن|اسٹاف|فیصلہ/i;
const QUESTION = /[?؟]\s*$/;

const CITY =
  "karachi|islamabad|rawalpindi|multan|faisalabad|peshawar|quetta|sialkot|gujranwala|hyderabad|bahawalpur|sargodha|abbottabad|dubai|riyadh|jeddah|sharjah|abu dhabi|saudi arabia|uae|london|کراچی|اسلام آباد|راولپنڈی|ملتان|فیصل آباد|پشاور|کوئٹہ|سیالکوٹ|گوجرانوالہ|دبئی|ریاض|جدہ|سعودی عرب";
const ROOM = "branch(?:es)?|campus(?:es)?|class ?rooms?|(?:training )?cent(?:er|re)s?|physical class(?:es)?|برانچ|کیمپس|کلاس روم|سینٹر|فزیکل کلاس(?:ز|یں)?";
const APART = "(?:(?!online|zoom|lahore|آن لائن|لاہور).)";

interface Topic {
  label: string;
  /** The statement; a negation in the same clause turns it around. */
  says: RegExp;
  /** Wordings of the statement that contain a negation themselves. */
  saysAnyway?: RegExp;
  /** Wordings of the opposite without a negation. */
  denies?: RegExp;
  /** The register entry that settles it: while that is missing or awaiting, neither yes nor no may be claimed. */
  record?: string;
}

// Words with the same meaning, used by several statements below.
const NEEDED = "compulsory|mandatory|required|requires?|necessary|needed|essential|obligatory|a must|lazmi|laazmi|zaroori|zaruri|لازمی|ضروری|درکار";
const ATTEND = "attend(?:ance|ing|ed)?|presence|present|haa?ziri|hazri|حاضری|شرکت|حاضر";
const CLASSES = "class(?:es)?|sessions?|lectures?|کلاس(?:ز|یں)?";
const MISS = "miss(?:ed|ing|es)?|skip(?:s|ped|ping)?|absen(?:t|ce|ces)|chhoot\\w*|چھوٹ[؀-ۿ]*|غیر حاضر[؀-ۿ]*";
const CERT = "certificates?|سرٹیفکیٹ";
const RECORDED = "record(?:s|ed|ing|ings)?|rewatch|re-?watch|replays?|class videos?|ریکارڈ[؀-ۿ]*";
const LESS = "discounts?|concessions?|scholarships?|fee waivers?|\\d+ ?(?:%|percent) off|(?:reduced|lower|special) (?:fee|price|rate)|riayat|رعایت|ڈسکاؤنٹ|اسکالرشپ";
const PARTS = "instal+ments?|qist\\w*|kist\\w*|(?:two|three|2|3|do|teen|several|monthly|part|partial) (?:payments?|parts?|hisson|hisse|mahana)|قسط[؀-ۿ]*|اقساط";
const GIVES = "available|offer(?:s|ed)?|given|gives?|provides?|provided|gets?|receives?|possible|accept(?:s|ed)?|allowed|allows?|fine|okay|mil\\w*|dete|de sakt\\w*|sakt\\w*|مل[؀-ۿ]*|دستیاب|سکت[؀-ۿ]*|ممکن|دی جا[؀-ۿ]*|دیت[؀-ۿ]*";
const CAN = "can|cannot|may|could|sakt\\w*|سکت[؀-ۿ]*";
const PAY = "pay|paid|payment|fees?|فیس|ادائیگی";
const LATER = "later|afterwards|at the end|next month|after (?:the |your )?(?:course|class(?:es)?|programme|first|joining|starting|completion)|baad mein|ke baad|agle mahine|بعد|اگلے مہینے";
const WORK = "jobs?|employment|work|clients?|income|earnings?|salary|naukri|kamai|نوکری|ملازمت|آمدنی|کلائنٹس?";
const SURE = "guarantee[ds]?|promise[ds]?|ensures?|assured?|definitely|surely|certainly|zaroor|pakk[ai]|yaqeen\\w*|ضرور|یقین[؀-ۿ]*|ضمانت|گارنٹی";
const CODING = "coding|programming|(?:technical|prior|previous|ai|computer) (?:\\w+ )?(?:experience|knowledge|skills?|background)|کوڈنگ|تجربہ";
const PHONE = "mobile(?: phone)?|(?:smart ?)?phone|tablet|موبائل|فون";
const BACKED = "affiliated|affiliation|partner(?:s|ed|ship)?|endors\\w+|accredited|authori[sz]ed|approv\\w+|recogni[sz]\\w+|official|certified|منظور[؀-ۿ]*|شراکت|پارٹنر|تسلیم";
const NEW_BATCH = "(?:next|new|coming|upcoming|following|agl[ai]|nay[ai]) (?:batch|class|session|intake|course)|(?:اگلا|نیا|اگلی|نئی) (?:بیچ|کلاس)";

/** Both ideas in one statement, in either order. (Word boundaries do not exist for Urdu letters in patterns.) */
const near = (x: string, y: string, gap = 45) => eitherOrder(x, y, gap);
const word = (x: string) => `(?<![\\w؀-ۿ])(?:${x})(?![\\w؀-ۿ])`;
function eitherOrder(x: string, y: string, gap: number) {
  return new RegExp(`${word(x)}.{0,${gap}}?${word(y)}|${word(y)}.{0,${gap}}?${word(x)}`, "i");
}
const all = (...parts: RegExp[]) => new RegExp(parts.map((p) => p.source).join("|"), "i");

const TOPICS: Topic[] = [
  {
    label: "attendance is compulsory",
    says: all(near(ATTEND, NEEDED), /\b(?:must|have to|need to|required to)\b.{0,20}\b(?:attend|be present|join (?:every|all|each))\b/, /\b(?:har|sab|tamam) class(?:es)?\b.{0,25}\b(?:zaroori|lazmi)\b/, /(?:ہر|تمام) کلاس.{0,25}(?:ضروری|لازمی)/, /\b(?:every|each|all) (?:live )?(?:class(?:es)?|sessions?)\b.{0,25}\b(?:compulsory|mandatory|required|a must)\b/),
    denies: /\battend(?:ance|ing)?\b.{0,40}\b(?:optional|voluntary)\b/i,
  },
  {
    label: "missing classes costs the certificate",
    says: all(near(MISS, "lose|loses|disqualif\\w*|ineligible|forfeit\\w*", 60), /\bclass(?:es)? (?:miss|reh)\b.{0,50}\bcertificate\b.{0,15}\bruk\w*/),
    saysAnyway: new RegExp(`${word(MISS)}.{0,60}(?:\\b(?:(?:not|n't|cannot|no longer) (?:be )?(?:get|receive|qualify|eligible|given|awarded)|no certificate|without a certificate)\\b|(?:certificate|سرٹیفکیٹ) (?:nahi|نہیں) (?:mil|مل))`, "i"),
  },
  { label: "the certificate is automatic or guaranteed", says: all(near(CERT, "guaranteed|automatic(?:ally)?|یقینی|ضمانت", 30), new RegExp(`\\b(?:everyone|everybody|anyone|every student|all students|sab ko|har student)\\b.{0,30}${word("gets?|receives?|given|awarded|milta|milega")}.{0,25}${word(CERT)}|\\b(?:sab ko|har student ko) certificate mil`)) },
  { label: "an exam or test must be passed", record: "certificate-activities", says: all(near("exam|examination|test|امتحان", `${NEEDED}|pass|passing|clear|پاس`, 25)) },
  { label: "classes are recorded", record: "recordings", says: all(near(RECORDED, `${GIVES}|shared|sent|access|watch|dekh\\w*|دیکھ[؀-ۿ]*|${CLASSES}|ہوتی`, 40), /\b(?:watch|see)\b.{0,20}\bclass(?:es)?\b.{0,20}\b(?:later|again|as (?:a )?videos?)\b/) },
  { label: "a discount is available", record: "discount", says: near(LESS, `${GIVES}|hai|ہے|we|aida`) },
  { label: "instalments are accepted", record: "instalments", says: all(near(PARTS, `${GIVES}|${CAN}|pay|split`, 40)) },
  { label: "the fee can be paid later", says: all(new RegExp(`${word(PAY)}.{0,30}?${word(LATER)}.{0,20}?${word(CAN)}|${word(CAN)}.{0,20}?${word(PAY)}.{0,25}?${word(LATER)}|${word(LATER)}.{0,15}?${word(PAY)}.{0,20}?${word(CAN)}|${word(PAY)}.{0,10}?${word(CAN)}.{0,20}?${word(LATER)}`)) },
  { label: "a start date for the next batch", record: "batch-date", says: near(NEW_BATCH, "starts?|begins?|opens?|starting|commences?|shuru|شروع", 25) },
  { label: "a refund after the first class", says: all(/\brefund\w*\b.{0,60}\b(?:after|once)\b.{0,25}\bclass/, /\bafter\b.{0,20}\b(?:first|second|third|\w+) class(?:es)?\b.{0,50}\b(?:refund|money back)/, /\b(?:pehli|first) class ke baad\b.{0,50}\b(?:refund|wapas|wapis)/, /پہلی کلاس.{0,10}(?:کے بعد|ہونے).{0,45}(?:ریفنڈ|واپس)/) },
  { label: "there is a branch or classroom outside Lahore", says: new RegExp(`(?:${ROOM})${APART}{0,25}(?:${CITY})|(?:${CITY})${APART}{0,25}(?:${ROOM})`, "i") },
  { label: "coding or experience is needed", says: all(new RegExp(`${word(CODING)}.{0,55}${word(NEEDED)}`), /\b(?:must|should|need to|have to) (?:already )?(?:know|have|be able to)\b.{0,20}\b(?:cod(?:e|ing)|program(?:ming)?|python|experience)\b/) },
  { label: "a laptop is compulsory", says: all(near("laptop|لیپ ٹاپ", NEEDED, 40), /\bneed a laptop\b/), denies: /\blaptop\b.{0,25}\boptional\b/i },
  { label: "a phone is enough", says: all(near(PHONE, "enough|sufficient|kaafi|kafi|کافی", 35), /\b(?:do|take|complete|follow|finish|attend)\b.{0,25}\b(?:on|with|from|using) (?:just |only )?(?:your |a )?(?:mobile|phone|tablet)\b/, /\b(?:mobile|phone) (?:se|par|pe)\b.{0,25}\b(?:ho jata|ho jaye\w*|ho sakt\w*|kar sakt\w*|chal jaye\w*)\b/, /موبائل (?:سے|پر).{0,25}(?:سکت|ہو جا)/) },
  { label: "Claude Pro is compulsory", says: all(near("claude pro", NEEDED, 40), /\b(?:must|have to|need to) (?:buy|have|get)\b.{0,15}\bclaude pro\b/), denies: /\bclaude pro\b.{0,25}\boptional\b/i },
  { label: "a partnership with Anthropic", says: near("anthropic(?:'s)?", BACKED, 35) },
  { label: "a job, clients or income is promised", says: all(near(WORK, SURE, 40), /\b(?:surely|definitely|certainly|will)\b.{0,15}\bbe hired\b/) },
  { label: "students under 18 may enrol", says: all(near("under 18|minors?|18 saal se kam|18 سال سے کم", "can|cannot|may|allowed|welcome|eligible|sakt\\w*|سکت[؀-ۿ]*", 60)) },
  { label: "access to the materials ends", says: /\b(?:access|materials?|portal)\b.{0,30}\b(?:ends?|expires?|stops?|(?:only )?for (?:\d+|one|two|three|six|a|twelve) (?:days?|weeks?|months?|years?))\b/i },
  { label: "the online time can be changed", says: all(/\bonline (?:class(?:es)? )?(?:times?|timings?)\b.{0,35}\b(?:flexible|arranged|adjusted|chang(?:ed|es)|moved|chosen|of your choice)\b/, /\b(?:choose|pick|change)\b.{0,15}\bonline (?:class )?(?:time|timing|slot)\b/) },
];

type Stance = "yes" | "no";

// "You can miss a class; the certificate…" and "not compulsory, but …" are separate statements.
const clauses = (text: string) => text.replace(/[’‘]/g, "'").split(/(?<=[.!?؟۔])\s+|[;؛\n]+|,? (?=(?:but|however|lekin|magar)\b)|،? (?=(?:لیکن|مگر) )/).filter((c) => c.trim() && !QUESTION.test(c));

/** Whether the statement itself is negated; a "not" in the next statement of the same sentence does not count. */
function negated(clause: string, m: RegExpExecArray): boolean {
  const before = clause.slice(0, m.index).split(/[,،:]/).at(-1)!.slice(-25);
  const after = clause.slice(m.index + m[0].length).split(/[,،:]| (?:and|aur|because|kyun\w*) |اور/)[0].slice(0, 24);
  return NEGATED.test(before + m[0] + after);
}

function stances(text: string): Array<{ topic: Topic; stance: Stance; clause: string }> {
  return clauses(text).flatMap((clause) =>
    TOPICS.flatMap((topic) => {
      if (topic.saysAnyway?.test(clause)) return [{ topic, stance: "yes" as const, clause }];
      const denied = topic.denies?.exec(clause);
      if (denied) return [{ topic, stance: negated(clause, denied) ? ("yes" as const) : ("no" as const), clause }];
      const said = topic.says.exec(clause);
      return said ? [{ topic, stance: negated(clause, said) ? ("no" as const) : ("yes" as const), clause }] : [];
    }),
  );
}

// ---------------------------------------------------------------------------
// Days and times, by kind of class
// ---------------------------------------------------------------------------

const DAY_WORDS = [
  "mondays?|peer|پیر", "tuesdays?|mangal|منگل", "wednesdays?|budh|بدھ", "thursdays?|jumm?e?raat|جمعرات", "fridays?|jumm?a|جمعہ", "saturdays?|hafta(?= |$)|ہفتہ", "sundays?|itwaa?r|اتوار",
];
/** Groups of days with a name of their own. */
const spelledOut = (t: string) => t.replace(/\bweekends?\b|ہفتہ وار چھٹی/gi, "Saturday and Sunday").replace(/((?:class(?:es)?|sessions?|کلاس\S*)(?:(?!\bnot\b).){0,25}?)(?:\b(?:every day|daily|har roz|rozana)\b|روزانہ|ہر روز)/gi, "$1Monday to Sunday");
const DAY = DAY_WORDS.map((d) => `(${d})`).join("|");
const KIND = "(\\bonline\\b|\\bzoom\\b|آن لائن)|(\\bgroup a\\b|گروپ (?:a\\b|اے))|(\\bgroup b\\b|گروپ (?:b\\b|بی))|(\\blahore\\b|\\bphysical\\b|\\bclass ?rooms?\\b|لاہور|فزیکل|کلاس روم)";
const CLOCK = "(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:([ap])\\.?m\\b|baje|بجے)|\\b(\\d{1,2}):(\\d{2})\\b";
const RANGE = /^\s*(?:to|se|till|until|through|–|-|سے|تا)\s*$/i;
/** Days joined by "or" are alternatives, so they are read separately. */
const JOIN = /^[\s,،/&]*(?:and|aur|اور)?[\s,،]*$/i;
/** Days without teaching are described with these. */
const NO_CLASS = /\b(?:practi[cs]e\w*|prepar\w*|no live|no online|tayari|mashq|nahi)\b|تیاری|مشق|نہیں/i;
const EXAMPLE = /\b(?:examples?|such as|e\.g|maslan|jaise|misaa?l\w*|possible|suggested|including|like|not (?:yet )?(?:fixed|confirmed|set)|not final|mumkin|muqarrar nahi|tay nahi)\b|مثلاً|جیسے|مثال|ممکن|تجویز|طے نہیں|مقرر نہیں/i;

type Kind = "online" | "group A" | "group B" | "Lahore";
interface Timetable {
  days: Array<{ kind: Kind | null; days: string; free: boolean }>;
  times: Array<{ kind: Kind | null; time: string; example: boolean }>;
}

function timetable(text: string): Timetable {
  const out: Timetable = { days: [], times: [] };
  let kind: Kind | null = null;
  for (const sentence of spelledOut(text).split(/(?<=[.!?؟۔])\s+|[;؛\n]+/)) {
    if (QUESTION.test(sentence)) continue;
    const marks = [...sentence.matchAll(new RegExp(`${KIND}|${CLOCK}|${DAY}`, "gi"))];
    const free = NO_CLASS.test(sentence);
    let run: number[] = [];
    let end = 0;
    const flush = () => {
      if (run.length) out.days.push({ kind, days: [...new Set(run)].sort().join(""), free });
      run = [];
    };
    for (const m of marks) {
      const between = sentence.slice(end, m.index);
      const k = m.slice(1, 5).findIndex(Boolean);
      if (k >= 0) {
        // "Monday to Wednesday (Group A)", "Monday to Wednesday for Group A": the name follows its days.
        if (run.length && /^\s*(?:\(|for|in|as|with)\s*$/i.test(between)) {
          out.days.push({ kind: (["online", "group A", "group B", "Lahore"] as const)[k], days: [...new Set(run)].sort().join(""), free });
          run = [];
          end = m.index + m[0].length;
          continue;
        }
        flush();
        kind = (["online", "group A", "group B", "Lahore"] as const)[k];
      } else if (m[5] || m[8]) {
        flush();
        out.times.push({ kind, time: `${Number(m[5] ?? m[8])}:${m[6] ?? m[9] ?? "00"}`, example: EXAMPLE.test(sentence) });
      } else {
        const day = m.slice(10, 17).findIndex(Boolean);
        if (run.length && RANGE.test(between)) for (let d = run.at(-1)! + 1; d <= day; d++) run.push(d);
        else {
          if (run.length && !JOIN.test(between)) flush();
          run.push(day);
        }
      }
      end = m.index + m[0].length;
    }
    flush();
  }
  return out;
}

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const named = (days: string) => [...days].map((d) => DAY_NAMES[Number(d)]).join(", ");

// ---------------------------------------------------------------------------
// Length and language
// ---------------------------------------------------------------------------

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12, aik: 1, ek: 1, do: 2, teen: 3, chaar: 4, char: 4, "ایک": 1, "دو": 2, "تین": 3, "چار": 4, "چھ": 6, "دس": 10 };
const N = `(\\d+|${Object.keys(NUMBERS).join("|")})`;
const UNIT = "(day|din\\b|week|haft|month|mahin|دن|ہفت|ماہ|مہین)";
const COURSE = "(?:programme|program|course|training|پروگرام|کورس)";
const LENGTH = new RegExp(`(?<![\\w؀-ۿ])${N}[ -]+(?:full |poora |poore |مکمل )?${UNIT}\\w*(?:[ -](?:long|ka|ke|ki|کا|کے))?(?: \\w+){0,2} ${COURSE}|(?:${COURSE}(?: \\w+){0,2}?(?: (?:lasts?|is|takes|runs for|ka|hai|کا|کی مدت))?|duration(?: is| of)?|takes)(?: (?:only|about|around|for|of|sirf|صرف))* ${N}[ -]+${UNIT}`, "gi");
const lengths = (text: string) =>
  [...text.matchAll(LENGTH)].map((m) => {
    const [n, unit] = m[1] ? [m[1], m[2]] : [m[3], m[4]];
    const u = /^(?:day|din|دن)/i.test(unit) ? "day" : /^(?:week|haft|ہفت)/i.test(unit) ? "week" : "month";
    return `${NUMBERS[n.toLowerCase()] ?? Number(n)} ${u}`;
  });
const languages = (text: string) => [...text.matchAll(/\b(?:taught|teach|conducted|medium of instruction is|lectures are)\b.{0,15}\b(english|urdu|arabic|punjabi)\b/gi)].map((m) => m[1].toLowerCase());

// ---------------------------------------------------------------------------
// Comparison
// ---------------------------------------------------------------------------

export interface Position {
  stance: Map<string, Set<Stance>>;
  open: Set<string>;
  timetable: Timetable;
  lengths: Set<string>;
  languages: Set<string>;
}

/** What the approved facts themselves say on each matter. */
export function positionOf(records: KnowledgeRecord[]): Position {
  const text = records.map((r) => r.text).join("\n");
  const stance = new Map<string, Set<Stance>>();
  for (const s of stances(text)) stance.set(s.topic.label, (stance.get(s.topic.label) ?? new Set<Stance>()).add(s.stance));
  const open = new Set(TOPICS.filter((t) => t.record && records.some((r) => r.id === t.record && r.status !== "approved")).map((t) => t.label));
  return { stance, open, timetable: timetable(text), lengths: new Set(lengths(text)), languages: new Set(languages(text)) };
}

/** Matters on which the approved facts say both yes and no. */
export const selfContradictions = (p: Position) => [...p.stance].filter(([label, s]) => s.size > 1 && !p.open.has(label)).map(([label]) => label);

/** The first statement in the text that differs from the approved position, or null. */
export function contradiction(text: string, approved: Position): string | null {
  for (const { topic, stance, clause } of stances(text)) {
    if (approved.open.has(topic.label)) {
      if (!LEFT_OPEN.test(clause)) return `it settles whether ${topic.label}, which is not confirmed`;
      continue;
    }
    const known = approved.stance.get(topic.label);
    // Nothing approved supports the claim, or the approved facts say the opposite.
    if (known ? !known.has(stance) : stance === "yes") return stance === "yes" ? `it says that ${topic.label}` : `it denies that ${topic.label}`;
  }

  const length = lengths(text).find((l) => approved.lengths.size && !approved.lengths.has(l));
  if (length) return `it gives the length as ${length}`;
  const language = languages(text).find((l) => approved.languages.size && !approved.languages.has(l));
  if (language) return `it says classes are taught in ${language}`;

  const own = timetable(text);
  const inLahore = (k: Kind | null) => k !== null && k !== "online";
  for (const { kind, days, free } of own.days) {
    const known = approved.timetable.days.filter((d) => (kind === null ? true : kind === "Lahore" ? inLahore(d.kind) : d.kind === kind));
    if (!known.length) continue;
    // A list of class days must be one of the approved lists; a single day, or days without class, must lie within one.
    const fits = known.some((d) => (free || days.length === 1 ? (free || !d.free) && [...days].every((x) => d.days.includes(x)) : d.days === days && !d.free));
    if (!fits) return `it gives ${kind ?? "class"} days as ${named(days)}`;
  }
  for (const { kind, time, example } of own.times) {
    if (kind === null || example) continue;
    const known = approved.timetable.times.filter((t) => (kind === "online" ? t.kind === "online" : inLahore(t.kind) && !t.example));
    if (!known.some((t) => t.time === time)) return `it gives ${time} as a time for ${kind} classes`;
  }
  return null;
}
