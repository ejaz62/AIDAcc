/*
 * Language helpers for Ask AIDA: text normalising, greetings and which language to reply in.
 * Kept apart from the answer engine so the chat window does not load the engine in the browser.
 */

export const WELCOME = "Aslamoalikum! Welcome to AIDA. How can I help you today?";

export type ReplyLanguage = "en" | "roman" | "urdu";

/** Lower-cases, strips punctuation (keeping Urdu letters) and collapses spaces. */
export function normalise(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "") // Arabic/Urdu diacritics
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const GREETING_PATTERNS: RegExp[] = [
  // Assalam-o-Alaikum and its many spellings: aslamoalikum, asalam u alaikum, salamualaikum, aoa…
  /\b(a?s+a?l+a?a?m+(\s?[uo]\s?|\s)?(a?l+a?[iy]+k+[uo]?m+|alaykum)?)\b/,
  /\bsa?la+m+\b/,
  /\baoa\b/,
  /\b(hello+|hel+o|hi+|hey+|hiya|salaam)\b/,
  /\bgood\s(morning|afternoon|evening|night|day)\b/,
  /\b(adaab|adab)\b/,
  /السلام|اسلام علیکم|سلام|ہیلو|ہائے|آداب|صبح بخیر|شام بخیر/,
];

/** Words that may accompany a greeting without making it a question. */
const GREETING_FILLER = new Set(
  "aida ask there everyone sir madam ji jee dear friend team all kaise kese ho hain hai aap ap how are you doing thanks thank".split(" "),
);

export function isGreeting(message: string): boolean {
  const text = normalise(message);
  if (!text || text.length > 80) return false;
  if (!GREETING_PATTERNS.some((p) => p.test(text))) return false;
  // Remove the greeting phrase(s) and see whether a real question remains.
  let rest = text;
  for (const p of GREETING_PATTERNS) rest = rest.replace(new RegExp(p.source, "g"), " ");
  const leftover = rest.split(/\s+/).filter((w) => w && !GREETING_FILLER.has(w) && !/^(o|u|wa|w|alaikum|alaykum|alikum|علیکم|عليكم)$/.test(w));
  return leftover.length === 0;
}

/** Words that mark a message as Roman Urdu (Urdu written in English letters). */
const ROMAN_URDU_MARKERS = new Set(
  "kya kia hai hain hy hn hoti hota hote kab kaise kese kaisay kitni kitna kitne milega milegi milenge milta milti sakta sakte sakti chahiye chahye karna karein krna karen karne mujhe muje mujhy aap ap apko apka wapas wapis paise pese paisay kaun kon kahan kidhar nahi nhi batain bataen batayen batao bataye ka ki ke ko se mein hum koi jayega jaye lein lena dena baad hoon hun raha rahi tha thi gaya jab agar lekin aur bhi wala wali mera meri main shukriya acha theek haan yeh woh kuch sab yahan".split(
    " ",
  ),
);

/** Common English words; used to recognise English when no Urdu signal is present. */
const ENGLISH_MARKERS = new Set(
  "what how is are can could would should do does did the a an you your i my me will when where who which why please tell get need about any there have has of for and to with after course this that it am".split(
    " ",
  ),
);

/** The language a single message is written in, or null when it gives no clear signal (e.g. "ok", "laptop?"). */
export function detectLanguageStrict(message: string): ReplyLanguage | null {
  if (/[؀-ۿ]/.test(message)) return "urdu";
  const words = normalise(message).split(" ").filter(Boolean);
  const roman = words.filter((w) => ROMAN_URDU_MARKERS.has(w)).length;
  const english = words.filter((w) => ENGLISH_MARKERS.has(w)).length;
  // "main" and "se" also occur in English text, so one such word among several English ones proves nothing.
  if (roman && roman * 2 >= english) return "roman";
  return english ? "en" : null;
}

/** The language a single message is written in (English when unclear). */
export function detectLanguage(message: string): ReplyLanguage {
  return detectLanguageStrict(message) ?? "en";
}

const ABOUT_TEACHING = /^(?:hi |hello |and |ok )?(?:is|are|will|do|does|kya)\b.*\b(?:course|class(?:es)?|lectures?|programme|program|teach\w*|taught|training)\b|\b(?:taught|teach|parha\w*|medium)\b|\bclass(?:es)?\b.*\b(?:hogi|hoti|hota|hongi)\b|(?:کلاس|کورس|پڑھا).*(?:ہوگ|ہوت|ہے|ہیں|جات)/;

/** An explicit request such as "reply in Urdu", "Roman Urdu mein batain" or "انگریزی میں". */
export function requestedLanguage(message: string): ReplyLanguage | null {
  const t = normalise(message);
  // "Is the course in Urdu?" asks about the teaching, not for a reply in Urdu.
  if (ABOUT_TEACHING.test(t) && !/\b(?:reply|answer|tell|explain|speak|write|bata\w*|jawab|samjha\w*|likh\w*)\b|بتا|جواب|سمجھا|لکھ/.test(t)) return null;
  if (/\broman\s*urdu\b/.test(t)) return "roman";
  if (/\b(in|mein|me|main)\s+urdu\b|\burdu\s+(mein|me|main|script|please)\b|اردو میں|اردو زبان/.test(t)) return "urdu";
  if (/\b(in|mein|me|main)\s+english\b|\benglish\s+(mein|me|main|please)\b|انگریزی میں|انگلش میں/.test(t)) return "en";
  return null;
}

/**
 * Chooses the reply language for a conversation: an explicit request wins; otherwise
 * the language of the current message; otherwise the language used earlier in the chat.
 */
export function conversationLanguage(message: string, previousUserMessages: string[] = []): ReplyLanguage {
  const explicitNow = requestedLanguage(message);
  if (explicitNow) return explicitNow;
  const now = detectLanguageStrict(message);
  if (now) return now;
  for (const prev of [...previousUserMessages].reverse()) {
    const lang = requestedLanguage(prev) ?? detectLanguageStrict(prev);
    if (lang) return lang;
  }
  return "en";
}

/** Tells the model which language to write in. Kept beside the visitor's message because the evidence is in English. */
export function languageNote(userMessages: string[]): string {
  const lang = conversationLanguage(userMessages.at(-1) ?? "", userMessages.slice(0, -1));
  if (lang === "roman") {
    return `The visitor is writing in Roman Urdu. Write every sentence, from the first word, in the natural everyday Roman Urdu a polite receptionist in Lahore would use. Never open with an English sentence such as "Thank you for..." or "I'm sorry to hear that": say it in Roman Urdu ("Batane ka shukriya", "Yeh sun kar afsos hua"). Use Urdu sentence structure ("aap ko certificate tab milta hai jab..."), not English words joined with hai. Put the facts into Roman Urdu; do not copy their English. Names, page paths and everyday words such as class, fee, course, laptop and certificate stay as they are. Do not mention or label the language.`;
  }
  if (lang === "urdu") {
    return "The visitor is writing in Urdu script. Write every sentence in natural, polite, everyday Urdu script, from the first word. Put the facts into Urdu; do not copy their English. Only names, page paths, Zoom and Certificate of Completion may stay in English letters. Do not mention or label the language.";
  }
  return "The visitor is writing in English. Reply in English.";
}

const sentences = (text: string) => text.split(/(?<=[.!?؟۔])\s+|\n+/).filter((s) => s.trim());
const isEnglishSentence = (s: string) => {
  const words = normalise(s).split(" ");
  return !/[\u0600-\u06ff]/.test(s) && words.length >= 4 && words.some((w) => ENGLISH_MARKERS.has(w)) && detectLanguageStrict(s) === "en";
};
const COURTESY = /^\W*(?:thank|thanks|sure|yes|hello|hi|great|of course|welcome)\b/i;

/**
 * Checks that a reply is in the visitor's language. An English courtesy opening ("Thank you for your
 * interest.") before a Roman Urdu or Urdu answer is dropped; any other English sentence makes the reply unfit.
 */
export function inVisitorsLanguage(reply: string, lang: ReplyLanguage): { reply: string; ok: boolean } {
  // A language label echoed from the note above, such as a closing "(Roman Urdu)".
  reply = reply.replace(/اے\s?آئی\s?ڈی\s?اے/g, "AIDA");
  reply = reply.replace(/\s*[([](?:in )?(?:roman urdu|urdu(?: script)?|english)[)\]]\s*$/i, "");
  // "Page: /programme" copied from the evidence.
  reply = reply.replace(/\s*\(?\bPage: ?\/[\w/#-]*\)?\.?/gi, "").trim();
  // A page path left hanging after the last sentence.
  reply = reply.replace(/([.!?؟۔])\s+\/[a-z][\w/#-]*\s*$/, "$1");
  const parts = sentences(reply);
  if (lang === "en") return { reply, ok: !parts.some((s) => /[\u0600-\u06ff]/.test(s) || (normalise(s).split(" ").length >= 4 && detectLanguageStrict(s) === "roman")) };
  if (parts.length > 1 && COURTESY.test(parts[0]) && isEnglishSentence(parts[0])) reply = reply.slice(reply.indexOf(parts[0]) + parts[0].length).trim();
  const rest = sentences(reply);
  const wrongScript = lang === "urdu" ? !/[\u0600-\u06ff]/.test(reply) : /[\u0600-\u06ff]/.test(reply);
  return { reply, ok: !wrongScript && !rest.some(isEnglishSentence) };
}
