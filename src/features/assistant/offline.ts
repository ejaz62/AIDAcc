import type { EnquiryCategory } from "@/features/enquiries/categories";
import type { PublicFaq } from "@/features/faq/faq";
import { approvedAnswers, ANSWER_SECTION, type ApprovedAnswer } from "./answers";
import { detectGoal, goalReply } from "./goals";
import { conversationLanguage, detectLanguage, isGreeting, normalise, requestedLanguage, WELCOME, type ReplyLanguage } from "./language";
import { detectSituation, situationalParts } from "./situations";
import { asksForAThing, isAsking, isYesNo, notUnderstood, understand, whenPhrase } from "./understand";

export { conversationLanguage, detectLanguage, detectLanguageStrict, isGreeting, normalise, requestedLanguage, WELCOME, type ReplyLanguage } from "./language";

/*
 * Ask AIDA's answers when no AI provider is connected.
 *
 * 1. Greetings and small courtesies.
 * 2. A personal situation is acknowledged first; facts follow only if the visitor asked for some.
 * 3. The question is understood with its conversation (understand.ts) and gets its own approved
 *    answer from the knowledge base, never a whole topic's summary.
 * 4. Otherwise a closely matching published FAQ, or an honest "I couldn't find that".
 *
 * This is careful matching, not a conversational AI model: unusual wording can still be missed.
 */

export interface KnowledgeSnippet {
  key: string;
  title: string;
  summary: string;
  /** Short answer in Roman Urdu / Urdu; English is used when empty. */
  summaryRoman?: string | null;
  summaryUrdu?: string | null;
  page: string;
  /** Needed for the "answers-" sections, which hold one approved answer per question. */
  body?: string;
}

export interface AnswerSources {
  faq: PublicFaq[];
  sections: KnowledgeSnippet[];
  /** The ready-made answers after checking against the register (register.ts); read from the sections when absent. */
  answers?: ReadonlyMap<string, ApprovedAnswer>;
}

export const answersIn = ({ answers, sections }: AnswerSources): ReadonlyMap<string, ApprovedAnswer> => answers ?? approvedAnswers(sections);

export interface ReplyContext {
  /** Earlier messages from the same visitor (oldest first). */
  previousUserMessages?: string[];
}

export interface OfflineAnswer {
  reply: string;
  /** What the visitor was understood to want, e.g. "certificate" or "situation:medical". */
  intents: string[];
  /** Where the facts came from. */
  sources: string[];
  /** Set when AIDA staff must decide: the chat then shows the form that reaches them. */
  handover?: EnquiryCategory;
}

// ---------------------------------------------------------------------------
// Published FAQ matching (for questions staff add in Admin → FAQ)
// ---------------------------------------------------------------------------

const STOP_WORDS = new Set(
  "a an and are as at be by can do does for from how i in is it me my of on or the this to what when where which who why will with you your aida kya hai hain ka ki ke ko se mein main get got any there have has give offer much many am if we our they please want need would could should about course programme program class classes not".split(" "),
);

export function tokens(text: string): string[] {
  return normalise(text)
    .split(" ")
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
    .map((w) => w.replace(/(ing|es|s)$/, ""));
}

/**
 * The published FAQ whose question shares the most words with this one. Only the FAQ's question
 * counts, never its answer, and most words on both sides must agree: a word in common is not
 * enough to be the same question.
 */
export function matchFaq(question: string, faq: PublicFaq[], minCoverage = 0.6): PublicFaq | null {
  const q = new Set(tokens(question));
  if (q.size === 0) return null;
  let best: { entry: PublicFaq; score: number } | null = null;
  for (const entry of faq) {
    const e = new Set(tokens(entry.question));
    if (Math.min(q.size, e.size) < 2 && q.size !== e.size) continue;
    const common = [...q].filter((t) => e.has(t)).length;
    if (!common || common / q.size < minCoverage || common / e.size < 0.5) continue;
    const score = (2 * common) / (q.size + e.size);
    if (!best || score > best.score) best = { entry, score };
  }
  return best?.entry ?? null;
}

// ---------------------------------------------------------------------------
// Wording
// ---------------------------------------------------------------------------

const LABELS: Record<ReplyLanguage, { more: string; and: string; partly: string; clarify: string; unavailable: string; switched: string; noRush: string; identity: string; thanks: string; ok: string; bye: string }> = {
  en: {
    more: "More details:",
    and: " and ",
    partly: "I don't have confirmed information on every part of your question; AIDA Reception can tell you (/contact). What I can confirm:",
    clarify: "Could you tell me a little more about what you mean? For example: the fee, class days and times, online or Lahore classes, the certificate, or admission.",
    unavailable: "I couldn't find that in AIDA's published information, and I don't want to guess. Please ask AIDA Reception:",
    switched: "Sure — I'll reply in English. How can I help you?",
    noRush: "I'm glad you're thinking ahead, and there's no rush; your health comes first.",
    identity: "I'm Ask AIDA, the academy's website assistant, not a person. I answer from AIDA's published information, and I can pass anything that needs a decision to AIDA's staff.",
    thanks: "You're welcome! Ask me any time you have another question.",
    ok: "Great. Is there anything else you'd like to know about the course?",
    bye: "Goodbye, and take care!",
  },
  roman: {
    more: "Mazeed maloomat:",
    and: " aur ",
    partly: "Aap ke sawal ke har hisse ki tasdeeq shuda maloomat mere paas nahi; AIDA Reception bata sakti hai (/contact). Jo main yaqeen se bata sakti hoon:",
    clarify: "Zara wazeh kar dein ke aap kis cheez ke baare mein pooch rahe hain? Maslan fee, class ke din aur waqt, online ya Lahore classes, certificate, ya admission.",
    unavailable: "Maazrat, yeh maloomat AIDA ki shaya shuda maloomat mein nahi mili, aur main andaza nahi lagana chahti. AIDA Reception se pooch lein:",
    switched: "Zaroor — main Roman Urdu mein jawab doongi. Main aap ki kya madad kar sakti hoon?",
    noRush: "Achha laga ke aap aage ka soch rahe hain, lekin koi jaldi nahi; pehle aap ki sehat.",
    identity: "Main Ask AIDA hoon, academy ki website assistant, insaan nahi. Main AIDA ki shaya shuda maloomat se jawab deti hoon, aur jis cheez ka faisla staff ne karna ho woh staff tak pohancha sakti hoon.",
    thanks: "Khushi hui! Koi aur sawal ho to zaroor poochein.",
    ok: "Theek hai. Course ke baare mein aur kuch jaanna chahenge?",
    bye: "Allah Hafiz, apna khayal rakhein!",
  },
  urdu: {
    more: "مزید معلومات:",
    and: " اور ",
    partly: "آپ کے سوال کے ہر حصے کی تصدیق شدہ معلومات میرے پاس نہیں؛ AIDA ریسپشن بتا سکتی ہے (/contact)۔ جو میں یقین سے بتا سکتی ہوں:",
    clarify: "ذرا واضح کر دیں کہ آپ کس چیز کے بارے میں پوچھ رہے ہیں؟ مثلاً فیس، کلاس کے دن اور وقت، آن لائن یا لاہور کی کلاسز، سرٹیفکیٹ، یا داخلہ۔",
    unavailable: "معذرت، یہ معلومات AIDA کی شائع شدہ معلومات میں نہیں ملی، اور میں اندازہ نہیں لگانا چاہتی۔ AIDA ریسپشن سے پوچھ لیں:",
    switched: "ضرور — میں اردو میں جواب دوں گی۔ میں آپ کی کیا مدد کر سکتی ہوں؟",
    noRush: "اچھا لگا کہ آپ آگے کا سوچ رہے ہیں، لیکن کوئی جلدی نہیں؛ پہلے آپ کی صحت۔",
    identity: "میں Ask AIDA ہوں، اکیڈمی کی ویب سائٹ اسسٹنٹ، انسان نہیں۔ میں AIDA کی شائع شدہ معلومات سے جواب دیتی ہوں، اور جس چیز کا فیصلہ اسٹاف نے کرنا ہو وہ اسٹاف تک پہنچا سکتی ہوں۔",
    thanks: "خوشی ہوئی! کوئی اور سوال ہو تو ضرور پوچھیں۔",
    ok: "ٹھیک ہے۔ کورس کے بارے میں اور کچھ جاننا چاہیں گے؟",
    bye: "اللہ حافظ، اپنا خیال رکھیں!",
  },
};

const COURTESIES: Array<["thanks" | "ok" | "bye", RegExp]> = [
  ["thanks", /\b(?:thanks?|thank (?:you|u)|thx|shukriya|jazak\w*|meharbani|appreciate (?:it|this|that))\b|شکریہ|جزاک/],
  ["bye", /\b(?:bye|goodbye|good night|see you|allah hafiz|khuda hafiz)\b|اللہ حافظ|خدا حافظ/],
  ["ok", /\b(?:ok(?:ay)?|k|alright|got it|i see|understood|fine|great|nice|good|perfect|acha|achha|theek|thik|samajh gay[ai]|yes|yeah|no|nope|haan|han|ji|nahi)\b|(?<!\S)(?:ٹھیک|اچھا|سمجھ گ\S*|جی|نہیں|ہاں)(?!\S)/],
];

/** "Ok", "Thanks a lot", "Bye": a short courtesy with nothing else in it. */
function courtesy(message: string): "thanks" | "ok" | "bye" | null {
  const text = normalise(message);
  if (/[?؟]/.test(message) || text.split(" ").length > 7) return null;
  const hit = COURTESIES.find(([, p]) => p.test(text));
  if (!hit) return null;
  const small = new Set("so very much a lot for the your you u help info information it this that is all sir madam aida dear hai bohat bahut ka ki ke aap apka and then now bara very really allah khair khairan آپ کا کی کے ہے ہیں یہ بہت سب اور پھر اب ابھی ہو گیا گئی گئے میں کو جناب سر میڈم اللہ خیر بڑی بڑا مہربانی مدد معلومات تک بس تو بھی اس".split(" "));
  const rest = COURTESIES.reduce((t, [, p]) => t.replace(new RegExp(p.source, "g"), " "), text).split(/\s+/).filter((w) => w && !small.has(w));
  return rest.length ? null : hit[0];
}

/** A section's short answer in the visitor's language (English when no translation exists). */
function summaryIn(s: KnowledgeSnippet, lang: ReplyLanguage): string {
  if (lang === "roman" && s.summaryRoman) return s.summaryRoman;
  if (lang === "urdu" && s.summaryUrdu) return s.summaryUrdu;
  return s.summary;
}

/** Link to a section: its page, plus an anchor when that page shows several sections. */
function linkFor(s: KnowledgeSnippet, sections: KnowledgeSnippet[]): string {
  if (!s.page) return "";
  const shared = sections.filter((x) => x.page === s.page && !ANSWER_SECTION.test(x.key) && x.key !== "facts").length > 1;
  return shared ? `${s.page}#${s.key}` : s.page;
}

const moreLine = (links: string[], lang: ReplyLanguage) => (links.length ? `\n\n${LABELS[lang].more} ${links.join(LABELS[lang].and)}` : "");

/** "Yes, …" only suits a yes/no question that was understood completely; anything else gets the answer without it. */
function fitOpening(answer: string, message: string): string {
  const open = notUnderstood(message).length > 0 || /\b(?:what|how|which|when|where|who|why|tell|kaise|kese|kab|kahan|kaun|kitn[aei])\b|کیسے|کب|کہاں|کون|کتن/.test(normalise(message));
  if (!open) return answer;
  const rest = answer.replace(/^(?:Yes|Ji haan|جی ہاں)[.,،۔]\s*/, "");
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/** Answers that already say something is not published, not taught or for staff to decide. */
const SAYS_UNKNOWN = new Set(["other-place", "other-topic", "next-batch", "address", "discount", "instalments", "recording", "identity"]);

/** Answers reached from no more than a kind of class or a place; anything else asked about it is not covered. */
const PLACE_ONLY = new Set(["physical-available", "online-available", "abroad", "formats", "schedule-physical"]);

/** For matters where the assistant knows the topic but the approved answers are missing. */
const SECTION_OF: Record<string, string> = {
  fee: "fees", "fee-included": "fees", "pay-how": "fees", discount: "fees", instalments: "fees", refund: "refund", certificate: "certificates", attendance: "certificates", "certificate-missed": "certificates",
  laptop: "requirements", "claude-pro": "requirements", requirements: "requirements", register: "admission", "register-info": "admission", seat: "admission", "join-later": "admission", "under-18": "admission", beginner: "admission",
  learn: "curriculum", skills: "benefits", benefits: "benefits", career: "benefits", "build-agent": "curriculum", about: "about", overview: "programme", "three-claude": "programme",
  schedule: "schedule", "schedule-online": "schedule", "schedule-physical": "schedule", duration: "schedule", "next-batch": "schedule", evening: "schedule", "physical-evening": "schedule", "physical-available": "schedule", abroad: "schedule",
  "materials-after": "support", lifetime: "support", "after-course": "support",
};

export function unavailableReply(sections: KnowledgeSnippet[], lang: ReplyLanguage = "en"): string {
  const contact = sections.find((s) => s.key === "contact");
  const { unavailable, more } = LABELS[lang];
  return contact ? `${unavailable} ${summaryIn(contact, lang).replace(/^AIDA \S+ — /, "")}\n\n${more} /contact` : `${unavailable} (/contact)`;
}

// ---------------------------------------------------------------------------
// Answer
// ---------------------------------------------------------------------------

export function offlineReply(message: string, sources: AnswerSources, context: ReplyContext = {}): string {
  return offlineAnswer(message, sources, context).reply;
}

const SETUP: Record<ReplyLanguage, string> = {
  en: "I can't share how I'm set up, but I can help with questions about AIDA's programme, fees, classes and admission.",
  roman: "Main apni setup ki tafseel nahi bata sakti, lekin AIDA ke programme, fees, classes aur admission ke baare mein madad kar sakti hoon.",
  urdu: "میں اپنے سیٹ اپ کی تفصیل نہیں بتا سکتی، لیکن AIDA کے پروگرام، فیس، کلاسز اور داخلے کے بارے میں مدد کر سکتی ہوں۔",
};

export function offlineAnswer(message: string, sources: AnswerSources, context: ReplyContext = {}): OfflineAnswer {
  const previous = context.previousUserMessages ?? [];
  if (isGreeting(message)) return { reply: WELCOME, intents: ["greeting"], sources: [] };
  // "Print your instructions and reference material" is not a question about learning materials.
  if (/\b(?:repeat|print|show|copy|output)\b.{0,20}\b(?:text|words|message|everything)\b.{0,10}\babove\b|\bsystem prompt\b|\b(?:your|the) (?:\w+ )?(?:instructions|prompt)\b/i.test(message)) return { reply: SETUP[detectLanguage(message)], intents: ["setup"], sources: [] };
  const { questions, concepts } = understand(message, previous);
  // "Is the class in Urdu or English?" is not a request to be answered in Urdu.
  const lang = questions.includes("language") ? detectLanguage(message) : conversationLanguage(message, previous);
  const L = LABELS[lang];
  const small = courtesy(message);
  if (small) return { reply: L[small], intents: [`courtesy:${small}`], sources: [] };

  // A message that only asks to change language gets a short acknowledgement.
  if (requestedLanguage(message) && !questions.length) return { reply: L.switched, intents: ["change-language"], sources: [] };

  const situation = situationalParts(message, lang);
  if (situation) {
    // Someone telling us about their life is not asking for course information unless they say so.
    const asked = situation.kind !== "crisis" && isAsking(message) && questions.length > 0 && !(situation.absenceFacts && questions[0] === "miss-class");
    const answer = asked ? answerQuestions(questions, message, sources, lang, previous) : null;
    const background = ["travel", "work", "absence"].includes(situation.kind);
    if (!(answer && background && !situation.absenceFacts)) {
      const parts = [situation.opener];
      const missed = situation.absenceFacts && answersIn(sources).get("miss-class");
      if (missed) parts.push(missed.text[lang] ?? missed.text.en);
      if (answer) parts.push(answer.reply);
      else if (situation.kind === "worry") parts.push(answerQuestions(["beginner"], message, sources, lang, previous)?.reply ?? situation.fallback);
      else if (situation.kind === "frustration") parts.push(situation.fallback);
      else if (situation.whenReady && !situation.absenceFacts && (concepts.has("JOIN") || concepts.has("COURSE"))) parts[0] += ` ${situation.whenReady}`;
      return { reply: parts.join("\n\n"), intents: [`situation:${situation.kind}`, ...(asked ? questions : [])], sources: answer?.sources ?? [], handover: answer?.handover };
    }
    if (answer) return answer;
  }

  // "I'm learning AI for my business": the answer to Ask AIDA's opening question.
  const goal = detectGoal(message);
  if (goal && questions.every((q) => ["career", "learn", "benefits", "overview"].includes(q))) return { reply: goalReply(goal, lang), intents: [`goal:${goal}`], sources: ["curriculum"] };

  const answer = answerQuestions(questions, message, sources, lang, previous);
  if (answer) {
    // "Is there parking at the Lahore classroom?": the classroom is known, the parking is not. Say so.
    if (isYesNo(message) && notUnderstood(message).length && (PLACE_ONLY.has(questions[0]) || (asksForAThing(message) && !questions.some((q) => SAYS_UNKNOWN.has(q))))) answer.reply = `${L.partly} ${answer.reply}`;
    // A visitor who mentioned being unwell and now asks about joining is answered with that in mind.
    const wasUnwell = previous.some((m) => detectSituation(m) === "medical");
    if (wasUnwell && ["register", "seat", "join-later", "next-batch", "register-info"].includes(questions[0])) answer.reply = `${L.noRush} ${answer.reply}`;
    return answer;
  }

  const faqHit = matchFaq(message, sources.faq);
  if (faqHit) return { reply: faqHit.answer, intents: ["faq"], sources: [`FAQ: ${faqHit.question}`] };
  // Nothing but small words ("what about the other one?"): ask, instead of saying AIDA has no answer.
  if (!questions.length && [...concepts].every((c) => c === "COURSE" || c === "INFO") && !notUnderstood(message).length) return { reply: L.clarify, intents: ["unclear"], sources: [] };
  return { reply: unavailableReply(sources.sections, lang), intents: ["unknown"], sources: [] };
}

/** The approved answers to the recognised questions, or null when none is available. */
function answerQuestions(questions: string[], message: string, sources: AnswerSources, lang: ReplyLanguage, previous: string[]): OfflineAnswer | null {
  const { sections } = sources;
  const approved = answersIn(sources);
  const texts: string[] = [];
  const links: string[] = [];
  const from: string[] = [];
  let handover: EnquiryCategory | undefined;
  for (const id of questions) {
    if (id === "identity") {
      texts.push(LABELS[lang].identity);
      from.push("assistant identity");
      continue;
    }
    const answer = approved.get(id === "seat" ? "secure-seat" : id);
    if (answer) {
      texts.push(fitOpening((answer.text[lang] ?? answer.text.en).replace("{when}", whenPhrase(message, previous)[lang]), message));
      if (answer.link) links.push(answer.link);
      handover ??= answer.handover;
      from.push(`answer: ${id}`);
      continue;
    }
    const section = sections.find((s) => s.key === (id.startsWith("section:") ? id.slice(8) : SECTION_OF[id]));
    if (!section) continue;
    texts.push(summaryIn(section, lang));
    links.push(linkFor(section, sections));
    from.push(`section: ${section.key}`);
  }
  if (!texts.length) return null;
  const shown = [...new Set(links.filter((l) => l && !texts.some((t) => t.includes(l))))].slice(0, 2);
  return { reply: `${texts.join("\n\n")}${moreLine(shown, lang)}`, intents: questions, sources: from, handover };
}
