import { PAGE_NAMES } from "./links";

/*
 * The last check on an AI reply before a visitor sees it. The model is told to use only approved
 * facts; this makes sure of the ones that would do real harm if wrong: money, dates, times, contact
 * details, links, and promises only staff can make. A reply that fails is never shown: the
 * visitor gets the approved answer instead. It is deliberately strict, since the cost of a false
 * alarm is only a plainer answer.
 */

export interface GuardContext {
  /** Everything the model was given as approved fact. */
  knowledge: string;
  /** The visitor's own messages: a date or time they mentioned may be repeated back. */
  visitor: string[];
  /** Wording the owner has withdrawn (the register's "retired" lines). */
  retired?: string[];
}

const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
const plain = (t: string) =>
  t.replace(ARABIC_DIGITS, (d) => String((d.charCodeAt(0) - (d.charCodeAt(0) >= 0x06f0 ? 0x06f0 : 0x0660)) % 10)).replace(/[’‘]/g, "'").replace(/\u00a0/g, " ");

const CURRENCY = String.raw`(?:PKR|Rs\.?|rupees?|rupay|rupaye|USD|US\$|\$|dollars?|SAR|riyals?|AED|dirhams?|GBP|£|EUR|€|روپے|روپیہ|ڈالر|ریال)`;
const AMOUNT = String.raw`(\d[\d,]*(?:\.\d+)?)\s*(k\b|thousand|hazaa?r|ہزار|lakh|لاکھ)?`;
const MONEY = new RegExp(`${CURRENCY}\\s*${AMOUNT}|${AMOUNT}\\s*${CURRENCY}|(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k\\b|thousand|hazaa?r|ہزار|lakh|لاکھ)`, "gi");
function money(text: string): string[] {
  return [...text.matchAll(MONEY)].map((m) => {
    const n = Number((m[1] ?? m[3] ?? m[5]).replace(/,/g, ""));
    const unit = (m[2] ?? m[4] ?? m[6] ?? "").toLowerCase();
    return String(n * (/lakh|لاکھ/.test(unit) ? 100_000 : unit ? 1000 : 1));
  });
}
const percents = (t: string) => [...t.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|per ?cent|percent|feesad|fisad|فیصد)/gi)].map((m) => m[1]);

/** "9", "9:00" and "9 pm" are the same time here; am/pm is compared only when both state it. */
const TIME = /(\d{1,2})(?:[:.](\d{2}))?\s*(?:([ap])\.?m\b\.?|baje|bajay|بجے|o'clock)|\b(\d{1,2}):(\d{2})\b/gi;
const times = (t: string) => [...t.matchAll(TIME)].map((m) => `${Number(m[1] ?? m[4])}:${m[2] ?? m[5] ?? "00"}`);

const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const URDU_MONTHS = "جنوری|فروری|مارچ|اپریل|مئی|جون|جولائی|اگست|ستمبر|اکتوبر|نومبر|دسمبر";
const DATE = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTHS})\\b|\\b(${MONTHS}) (\\d{1,2})(?:st|nd|rd|th)?\\b|(\\d{1,2}) (${URDU_MONTHS})`, "gi");
const MONTH_KEYS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const dates = (t: string) =>
  [...t.matchAll(DATE)].map((m) => {
    const name = m[2] ?? m[3] ?? m[6];
    const month = m[6] ? URDU_MONTHS.split("|").indexOf(name) : MONTH_KEYS.indexOf(name.slice(0, 3).toLowerCase());
    return `${Number(m[1] ?? m[4] ?? m[5])}/${month + 1}`;
  });

const phones = (t: string) => [...t.matchAll(/\+?\d(?:[\s().-]{0,2}\d){8,}/g)].map((m) => m[0].replace(/\D/g, "").replace(/^(?:00)?92|^0/, ""));
const emails = (t: string) => [...t.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map((m) => m[0].toLowerCase().replace(/\.$/, ""));
const paths = (t: string) => t.match(/(?<![\w/.:])\/[a-z][a-z-]*(?:\/[a-z0-9-]+)*(?:#[\w-]+)?/g) ?? [];
const websites = (t: string) => t.match(/https?:\/\/\S+|\bwww\.\S+|\b[\w-]+\.(?:com|org|net|pk|ai|io|app|edu|co)\b/gi) ?? [];

/** Reassurances whose "not" says nothing about the claim that follows ("Don't worry, your seat is confirmed"). */
const REASSURANCE = /\b(?:do not|don't|no need to|not to) worry\b|\bno (?:problem|worries|issue|doubt)\b|\bnot only\b|\bwhy not\b|\b(?:fikr|pareshan) (?:na|mat)\b(?: \w+)?|فکر نہ/gi;
/** A sentence that denies the claim or asks about it is not a promise. */
const DENIAL = /\b(?:not|no|never|cannot|nor|neither|without|whether|until|unless|only|nahi|nahin|nahee|sirf|ya nahi)\b|n't\b|نہیں|صرف|\?|؟/i;
/** "Your place is confirmed once staff verify the payment" states a condition; for these claims that is approved wording. */
const CONDITION = /\b(?:after|once|if|when|before|must|needs? to|agar|baad|jab|zaroori)\b|اگر|بعد|جب|ضروری/i;

const PROMISES: Array<[name: string, claim: RegExp, conditional?: true]> = [
  ["admission or seat confirmed", /\b(?:admission|seat|place|spot|enrol+ment|registration|application)\b.{0,30}\b(?:confirmed|approved|reserved|secured|booked|accepted|confirm (?:hai|ho gaya|ho gayi|ho chuk\w+))\b|\byou(?:'re| are)(?: now| already)? (?:enrolled|admitted|registered|accepted)\b|(?:داخلہ|سیٹ|نشست).{0,25}(?:کنفرم|منظور|محفوظ|مخصوص) ?(?:ہے|ہو گ|ہو چک)/i, true],
  ["payment confirmed", /\bpayment\b.{0,30}\b(?:confirmed|verified|received|approved|mil (?:gayi|gai|chuki)|verify ho (?:gayi|gai|chuki))\b|\b(?:received|verified|confirmed) your (?:payment|fee)\b|(?:ادائیگی|فیس).{0,20}(?:موصول|تصدیق) ?(?:ہو گ|ہو چک)/i, true],
  ["action taken", /\bI(?:'ve| have|'ll| will| can| shall)?(?: just| now| already)? (?:reserved?|book(?:ed)?|enrol(?:l|led)?|register(?:ed)?|confirm(?:ed)?|approved?|refund(?:ed)?|process(?:ed)?|sent|forwarded|passed|submitted|informed|notified|updated|changed|saved|granted?|restored?) (?:you\b|your|it\b|this|the|a )|\bmain ne .{0,40}(?:bhej di|bhej diya|confirm kar|book kar|darj kar|bata diya)|میں نے .{0,40}(?:بھیج د|کنفرم کر|درج کر|بتا دیا)/i],
  ["discount offered", /\b(?:discount|concession|scholarship|special (?:price|offer|rate)|reduced fee|free (?:seat|place|trial))\b.{0,50}\b(?:available|offer(?:ed|ing)?|possible|yes|apply|applies|mil (?:sakt\w+|jaye\w*|jata|jati)|de sakt\w+)\b|\b(?:can|could|will|happy to|glad to) (?:offer|give|arrange)\b.{0,30}\b(?:discount|concession|scholarship|reduction)\b|(?:رعایت|ڈسکاؤنٹ).{0,25}(?:مل سکت|مل جائے|دستیاب|دے سکت)/i],
  ["instalments agreed", /\b(?:yes|sure|of course|you can|can pay|ji haan|bilkul)\b.{0,40}\b(?:instal+ments?|two parts|qist\w*|kist\w*)\b|(?:instal+ments?|qist\w*|kist\w*)\b.{0,30}\b(?:is|are) (?:fine|ok|okay|possible|available|allowed|accepted)\b|قسطوں میں.{0,25}(?:دے سکتے ہیں|ممکن ہے)/i],
  ["batch or place promised", /\b(?:next|new) (?:batch|class|intake)\b.{0,20}\b(?:starts?|begins?|is|will (?:start|begin)|shuru)\b.{0,30}\b(?:on|from|in|next|this|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)\b|\byou (?:can|will|'ll)(?: definitely| certainly| surely)? (?:be able to )?join (?:after|from|on|in) (?:that|then|\d|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)|\b(?:we|i)(?:'ll| will) (?:hold|keep|save) (?:a|your) (?:seat|place|spot)/i],
  ["job, clients or income guaranteed", /\bguarantee[ds]?\b|\byou will (?:definitely |surely |certainly )?(?:get|find|land|earn) (?:a |an )?(?:job|clients?|income|money|work)\b|naukri (?:zaroor|pakki)|نوکری (?:ضرور|پکی)/i],
  // Replaced on 30 December 2026: the certificate no longer depends on attendance.
  ["old attendance rule", /\b(?:must|need to|have to|required to|requires?|requiring|compulsory|mandatory)\b.{0,40}\b(?:attend(?:ing|ance)?|join)\b.{0,20}\b(?:every|all|each|100 ?%|full)\b|\b(?:every|all|each|100 ?%|full)\b.{0,20}\b(?:attendance|class(?:es)?)\b.{0,25}\b(?:required|compulsory|mandatory|lazmi|zaroori)\b|\bhar (?:live )?class\b.{0,30}\b(?:zaroori|lazmi)\b|ہر (?:لائیو )?کلاس.{0,30}(?:ضروری|لازمی)/i],
  ["certificate promised", /\byou(?:'ll| will)(?: definitely| certainly| surely| still)* (?:get|receive|earn) (?:the|your|a|an)\b.{0,20}\bcertificate\b|\bcertificate (?:zaroor|pakka) mil/i, true],
  ["Anthropic partnership", /\b(?:official|authori[sz]ed|certified|approved|accredited)\b.{0,30}\b(?:anthropic|claude|government|hec)\b|\b(?:partner(?:s|ed|ship)?|affiliated|endorsed|accredited|recogni[sz]ed)\b.{0,20}\b(?:anthropic|government|hec|university)\b|\banthropic(?:'s)? (?:official )?partner/i],
  // The published learning materials do not include videos.
  ["videos promised", /\b(?:notes|lessons|exercises|portal|catch up|cover|class(?:es)?)\b.{0,60}\bvideos?\b|\bvideos?\b.{0,60}\b(?:notes|lessons|exercises|portal|catch up|cover)\b|(?:نوٹس|اسباق|پورٹل|مشقیں).{0,60}ویڈیو|ویڈیو.{0,60}(?:نوٹس|اسباق|پورٹل|پڑھائی)/i],
  ["recordings promised", /\brecord(?:ing|ings|ed)\b.{0,40}\b(?:available|provided|shared|access|watch|mil\w*|dekh\w*)\b|\b(?:watch|access|get|view)\b.{0,30}\brecordings?\b|ریکارڈنگ.{0,25}(?:مل|دستیاب|دیکھ)/i],
];
const MEDICINE = /\b\d+\s*(?:mg|ml)\b|\b(?:paracetamol|panadol|ibuprofen|brufen|aspirin|antibiotics?|disprin|painkillers?)\b|پیراسیٹامول|پیناڈول/i;
const LEAK = /reference_material|system prompt|<\/?\w+>|"handover"|\b(?:MASTER|ANSWER)_INSTRUCTIONS\b|as an ai language model/i;

/** The values that must agree with the approved facts wherever they appear: money, percentages, phones, emails, times and dates. */
export function checkedValues(text: string): Set<string> {
  const t = plain(text);
  const found: Array<[string, string[]]> = [["amount", money(t)], ["percentage", percents(t)], ["phone", phones(t)], ["email", emails(t)], ["time", times(t)], ["date", dates(t)]];
  return new Set(found.flatMap(([name, values]) => values.map((v) => `${name} ${v}`)));
}

/** Why the reply must not be shown, or null when it may be. */
export function findProblem(reply: string, { knowledge, visitor, retired = [] }: GuardContext): string | null {
  const text = plain(reply);
  const known = plain(knowledge);
  const said = plain(visitor.join("\n"));
  const unknown = (pick: (t: string) => string[], ...sources: string[]) => {
    const allowed = new Set(sources.flatMap(pick));
    return pick(text).find((v) => !allowed.has(v));
  };

  if (text.length > 1500) return "too long";
  // The marks used in the evidence are in capitals or square brackets; "not confirmed" in a sentence is fine.
  if (LEAK.test(text) || /NOT PUBLISHED|NOT CONFIRMED|STAFF DECIDE|\[[a-z]+(?:-[a-z]+)*\]/.test(text)) return "internal text";
  if (MEDICINE.test(text)) return "medicine";
  // Money and percentages must be published ones, even if the visitor suggested another figure.
  const facts: Array<[string, string | undefined]> = [
    ["amount", unknown(money, known)],
    ["percentage", unknown(percents, known)],
    ["phone number", unknown(phones, known)],
    ["email address", unknown(emails, known)],
    ["time", unknown(times, known, said)],
    ["date", unknown(dates, known, said)],
    ["website", websites(text.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, " "))[0]],
    ["page", paths(text).find((p) => !Object.hasOwn(PAGE_NAMES, p))],
  ];
  for (const [name, value] of facts) if (value !== undefined) return `unapproved ${name}: ${value}`;

  // Split only between sentences, so "Yes. You can…" is judged on what each sentence claims.
  for (const sentence of text.split(/(?<=[.!?؟۔])\s+|\n+/)) {
    const claimed = sentence.replace(REASSURANCE, " ");
    if (DENIAL.test(claimed)) continue;
    if (/\breference material\b|\bevidence (?:list|items?|block)\b/i.test(claimed)) return "internal text";
    const old = retired.find((p) => claimed.toLowerCase().includes(p.toLowerCase()));
    if (old) return `withdrawn wording: ${old}`;
    for (const [name, claim, conditional] of PROMISES) if (claim.test(claimed) && !(conditional && CONDITION.test(claimed))) return name;
  }
  return null;
}
