/*
 * Recognises when a visitor shares something personal (illness, a bereavement, travel, a worry,
 * good news) or says they will miss a class, and supplies a short, sincere reply in their language.
 *
 * Boundaries (deliberate): the wording expresses care but never makes a commitment on AIDA's
 * behalf — no attendance exemptions, extra or private classes, recordings, batch dates or medical
 * advice beyond "follow your doctor's instructions". Religious wording is used in Urdu and Roman
 * Urdu, where it is usual, and in English only when the visitor uses it first.
 */
import { normalise, type ReplyLanguage } from "./language";

export type Situation = "crisis" | "bereavement" | "medical" | "family" | "travel" | "work" | "worry" | "hardship" | "frustration" | "celebration" | "achievement";

const latin = (words: string) => `\\b(?:${words})\\b`;
const either = (words: string, urdu: string) => new RegExp(`${latin(words)}|${urdu}`);

const PERSONAL = either("i|im|my|me|we|our|main|mein|mera|meri|mere|mujhe|muje|hum|hamar[aei]|mene", "میں|میرا|میری|میرے|مجھے|ہم|ہمار");

/** Checked in this order: the first match wins (a bereavement outweighs travel, and so on). */
const SITUATIONS: Array<[Situation, RegExp]> = [
  ["crisis", either("suicid\\w*|kill myself|end my life|want to die|don t want to live|hurt myself|self harm|khudkushi|marna chahta|marna chahti", "خودکشی|مرنا چاہ")],
  ["bereavement", either("funeral|passed away|(?:has|have) died|died|death (?:in|of)|bereave\\w*|lost my (?:father|mother|brother|sister|wife|husband|son|daughter)|fotgi|faut|int[ei]qa+l|janaza", "فوتگی|انتقال|جنازہ|وفات")],
  ["medical", either("(?:hernia|heart|eye|knee|back|major|minor|\\w+) (?:operation|surgery)|(?:had|have|an|my|mera|the|after|for|for an|from an) (?:\\w+ )?operations?|operation (?:hua|hai|ho|tha|karwa\\w*)|surgery|surgeries|operated|headache|sar (?:mein )?dard|migraine|hospital\\w*|sick|sickness|ill|illness|unwell|not (?:feeling )?well|fever|flu|dengue|covid|injur\\w+|accident|fractured?|treatment|recover(?:y|ing)?|diagnosed|chemotherapy|dialysis|pregnan\\w*|expecting (?:a )?(?:baby|child)|wife is expecting|(?:broke|broken|hurt|sprained) (?:my|her|his) \\w+|dengue|migraine|depress\\w*|(?:back|chest|severe|bad|lot of) pain|(?:eye|heart|kidney|health) (?:problem|issue|infection|pain)|medical (?:problem|issue|condition|reason|leave|emergency)|b(?:i|ee|e)mar\\w*|ila+j|bukhar|tabiy?at|tabeeat (?:kharab|theek nahi)|sehat (?:kharab|theek nahi)", "بیمار|علاج|ہسپتال|ہسپتال|بخار|طبیعت|آپریشن|سرجری|حادثہ")],
  ["family", either("family emergency|emergency|family (?:problem|issue|matter)|gharelu masla|ghar mein masla|ghar ka masla", "ایمرجنسی|گھریلو مسئلہ")],
  ["frustration", either("frustrat\\w*|angry|upset|annoyed|disappointed|fed up|not working|doesn t work|does not work|nobody (?:replies|replied|answers|answered)|no one (?:replies|replied|answers|answered)|naraz|ghus+a|tang aa\\w*", "ناراض|غصہ|تنگ آ")],
  ["worry", either("nervous|scared|afraid|worried|anxious|stressed|confused|not sure (?:if|whether) i|i doubt|too (?:difficult|hard) for me|not confident|pareshan|dar+ lag\\w*|mushkil lag\\w*|samajh nahi aa\\w*", "پریشان|ڈر لگ|مشکل لگ")],
  ["hardship", either("lost my job|jobless|unemployed|berozgar|failed (?:my|in|the)|useless|hopeless|divorc\\w*|(?:feel|feeling|am|m) (?:so |very |really )?(?:sad|lonely|down|low|exhausted|burnt out)|(?:hard|tough|difficult|bad) (?:time|days?|phase|situation)|money problems?|udaas|dukhi", "اداس|بے روزگار|مشکل وقت|مشکل حالات")],
  ["achievement", either("i passed|got (?:a|the|my) (?:new )?job|got hired|(?:my|got (?:a|my)) first (?:\\w+ )?client|launched my|published my|built my|my website is live|got (?:a )?promot\\w*|i won|kamyab ho\\w*|job mil gayi|pass ho gay[ai]|client mil gaya", "کامیاب ہو|نوکری مل گئی|پاس ہو")],
  ["celebration", either("getting married|got married|my wedding|meri shaadi|shaadi hai|newborn|new baby|had a baby|baby (?:was |is )?born|blessed with|just got engaged|became a (?:father|mother)|beta hua|beti hui", "میری شادی|شادی ہے")],
  ["travel", either("travel+ing|travel+ed|on a (?:trip|tour|journey)|(?:my|a) (?:trip|tour|flight|journey)|out of (?:town|city|country|station)|vacation|on holiday|umrah|hajj|safar|flight", "سفر|عمرہ|حج پر|پرواز")],
  ["work", either("office|job|shift|duty|meeting|overtime|my boss|deadline|work|kaam|naukri|daft[ae]r", "دفتر|کام|ڈیوٹی|نوکری")],
];

/** Health words that describe a field of work or study rather than the visitor's own health. */
const HEALTH_AS_A_SUBJECT = either("(?:i am|i m|im|as) (?:a |an )?(?:doctor|nurse|dentist|surgeon|pharmacist|medical (?:student|professional))|(?:health ?care|medical|health) (?:sector|industry|field|business|student|store|college|clinic)|my (?:clinic|hospital)(?! stay)|for (?:a |my )?(?:hospitals?|clinics?|doctors?)", "ڈاکٹر ہوں");

const ABSENCE = either(
  "miss|missing|missed|(?:unable|not able|won t be able|not be able|cannot|can t|couldn t|won t) (?:to )?(?:attend|come (?:to|for|in) (?:the |today s |tomorrow s |this |my )?class|come (?:today|tomorrow)|join (?:the |today s |tomorrow s |this )?class)|(?:may|might|will) not attend|won t attend|absent|absence|skip|on leave|need leave|chutti|nahi aa sak\\w*|nahi aa rah\\w*|class nahi (?:le|attend)|attend nahi",
  "شامل نہیں|نہیں آ سک|غیر حاضر|چھٹی",
);
const HYPOTHETICAL = either("if|what happens|agar|suppose|in case", "اگر");

/** "I missed half the programme. Can I catch up?" asks for an answer, not for thanks. */
const CATCH_UP = either("catch up|cover kar\\w*|make up for", "پورا کر سک");

function text(message: string): string {
  // "How does it work?" is about AIDA, not the visitor's job or a complaint.
  return normalise(message).replace(/\bhow (?:\S+ ){0,6}works?\b|\bkaise kaam kar\w*/g, " ").replace(/کیسے کام کر/g, " ");
}

/** The visitor says they will miss (or missed) a class — not "what happens if I miss a class?". */
export function mentionsAbsence(message: string): boolean {
  const t = text(message);
  return ABSENCE.test(t) && !HYPOTHETICAL.test(t) && !CATCH_UP.test(t);
}

export function detectSituation(message: string): Situation | null {
  const t = text(message);
  if (HYPOTHETICAL.test(t) && !/\bi (?:am|have|had|was)\b/.test(t)) return null;
  for (const [situation, pattern] of SITUATIONS) {
    if (!pattern.test(t)) continue;
    if (situation === "medical" && HEALTH_AS_A_SUBJECT.test(t)) continue;
    // Work matters here only when it stops the visitor attending; otherwise it is ordinary background.
    if (situation === "work" && !mentionsAbsence(message)) continue;
    if (!PERSONAL.test(t) && !["bereavement", "family", "medical", "frustration", "achievement", "crisis"].includes(situation)) continue;
    return situation;
  }
  return null;
}

/** Someone in the visitor's family is ill, not the visitor. */
export const relativeIsIll = (message: string) => detectSituation(message) === "medical" && RELATIVE.test(normalise(message));

const MISSES_CLASS = either(
  "(?:can t|cannot|can not|won t|unable to|not able to|couldn t) (?:be able to )?(?:make|take|join|attend|come) (?:\\S+ ){0,3}(?:class|session|lecture)\\w*|class\\w* (?:\\S+ ){0,2}nahi (?:le|aa|kar|attend|join|ho)\\w*|class\\w* (?:\\S+ ){0,2}(?:attend|join) nahi",
  "کلاس (?:\\S+ ){0,3}نہیں (?:لے|آ|کر|اٹینڈ|ہو)|کلاس (?:\\S+ ){0,2}(?:اٹینڈ|شامل|شرکت) (?:\\S+ )?نہیں",
);
const A_CLASS = /\b(?:class\w*|session|lecture)\b|کلاس/;
/** Someone who has not joined yet has no class to catch up on. */
const NOT_JOINED = /\b(?:join\w*|enrol\w*|admission|apply\w*|interested|dakh?ila)\b|شامل|داخل/;
/** "I can't attend evening classes" is about which class suits, not about a missed one. */
const WHICH_CLASS = /\b(?:evening|morning|afternoon|physical|online|time|timings?|baje|waqt|daily|every|roz|rozana)\b|شام|وقت|بجے|روزانہ|آن لائن|فزیکل/;
const THIS_DAY = /\b(?:today\w*|tonight\w*|tomorrow\w*|yesterday|aaj|kal|this week|next week|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b|آج|(?<!\S)کل(?!\S)/;

/**
 * The visitor is ill, or says they cannot attend a class: besides kind words they need to know that they can
 * catch up in the Student Portal. Not for a question of another kind, or for someone who has yet to join.
 */
export function needsCatchUp(message: string): boolean {
  const t = text(message);
  if (HYPOTHETICAL.test(t) || CATCH_UP.test(t)) return false;
  if (NOT_JOINED.test(t) && !A_CLASS.test(t)) return false;
  if (mentionsAbsence(message) || MISSES_CLASS.test(t)) return THIS_DAY.test(t) || (A_CLASS.test(t) && !WHICH_CLASS.test(t)) || detectSituation(message) === "medical";
  return detectSituation(message) === "medical" && !RELATIVE.test(t) && !/[?؟]/.test(message) && !NOT_JOINED.test(t);
}

type Lines = Record<ReplyLanguage, string>;

const FAITH = /\b(?:in ?sha ?allah|al ?hamdulil+ah|ma ?sha ?allah|allah|dua|duas|pray|prayers?|assalam\w*|salam)\b|اللہ|دعا|السلام/;
const RELATIVE = either("my (?:father|mother|wife|husband|son|daughter|brother|sister|parents?|family|child|uncle|aunt|grand\\w+)|(?:mer[aei]|hamar[aei]) (?:walid\\w*|waldain|abbu|ammi|maa|bhai|behan|biwi|shohar|beta|beti|bachi|bacha|bache)|(?:mer[aei]) (?:father|mother|brother|sister)", "والد|والدہ|بیوی|شوہر|بھائی|بہن|بیٹ|امی|ابو");
const OPERATION = /\b(?:operat\w+|surger(?:y|ies))\b|آپریشن|سرجری/;

function medicalOpener(t: string): Lines {
  const en = FAITH.test(t) ? "I pray for" : "I wish";
  if (RELATIVE.test(t)) {
    return {
      en: `I'm sorry to hear that. ${en === "I wish" ? "I wish them" : "I pray for"} ${en === "I wish" ? "a full and quick recovery" : "their good health and a quick recovery"}, and please look after yourself too. Your family comes first.`,
      roman: "Yeh sun kar afsos hua. Allah unhein jald sehat ata farmaye. Aap apna bhi khayal rakhein; is waqt aap ki family sab se pehle hai.",
      urdu: "یہ سن کر افسوس ہوا۔ اللہ انہیں جلد صحت عطا فرمائے۔ آپ اپنا بھی خیال رکھیں؛ اس وقت آپ کی فیملی سب سے پہلے ہے۔",
    };
  }
  if (OPERATION.test(t)) {
    return {
      en: `${en === "I wish" ? "I'm sorry to hear you've been through this, and I wish you good health and a smooth recovery." : "I pray for your good health and a smooth recovery."} Please rest well, follow your doctor's instructions and take any medicines as directed. Your health comes before the course.`,
      roman: "Allah aap ko sehat de aur aap ki recovery aasaan ho. Achhi tarah aaram karein, doctor ki hidayaat par amal karein aur dawaiyan waqt par lein. Aap ki sehat course se pehle hai.",
      urdu: "اللہ آپ کو صحت دے اور آپ کی صحت یابی آسان ہو۔ اچھی طرح آرام کریں، ڈاکٹر کی ہدایات پر عمل کریں اور دوائیں وقت پر لیں۔ آپ کی صحت کورس سے پہلے ہے۔",
    };
  }
  return {
    en: `I'm sorry to hear you're not well. ${en === "I wish" ? "I wish you a smooth recovery" : "I pray for your good health"}; please rest and follow your doctor's advice. Your health comes first.`,
    roman: "Yeh sun kar afsos hua. Allah aap ko jald sehat de; aaram karein aur apne doctor ki baat par amal karein. Aap ki sehat sab se pehle hai.",
    urdu: "یہ سن کر افسوس ہوا۔ اللہ آپ کو جلد صحت دے؛ آرام کریں اور اپنے ڈاکٹر کی بات پر عمل کریں۔ آپ کی صحت سب سے پہلے ہے۔",
  };
}

const OPENERS: Record<Exclude<Situation, "medical">, Lines> = {
  crisis: {
    en: "I'm really sorry you're feeling this way, and I'm glad you said it. I'm only a website assistant, so please talk to someone you trust right now, and call your local emergency service if you might be in danger. You matter far more than any course.",
    roman: "Mujhe bohat afsos hai ke aap aisa mehsoos kar rahe hain, aur achha kiya ke aap ne bataya. Main sirf website assistant hoon, is liye abhi kisi qareebi shakhs se baat karein, aur khatra ho to foran emergency service ko call karein. Aap kisi bhi course se kahin zyada aham hain.",
    urdu: "مجھے بہت افسوس ہے کہ آپ ایسا محسوس کر رہے ہیں، اور اچھا کیا کہ آپ نے بتایا۔ میں صرف ویب سائٹ اسسٹنٹ ہوں، اس لیے ابھی کسی قریبی شخص سے بات کریں، اور خطرہ ہو تو فوراً ایمرجنسی سروس کو کال کریں۔ آپ کسی بھی کورس سے کہیں زیادہ اہم ہیں۔",
  },
  hardship: {
    en: "I'm sorry, that sounds really difficult. Please be kind to yourself; a hard time doesn't decide what you can do next.",
    roman: "Yeh sun kar afsos hua, yeh waqai mushkil waqt hai. Himmat rakhein; mushkil waqt yeh tay nahi karta ke aap aage kya kar sakte hain.",
    urdu: "یہ سن کر افسوس ہوا، یہ واقعی مشکل وقت ہے۔ ہمت رکھیں؛ مشکل وقت یہ طے نہیں کرتا کہ آپ آگے کیا کر سکتے ہیں۔",
  },
  bereavement: {
    en: "I'm so sorry for your loss. Please take all the time you need to be with your family.",
    roman: "Yeh sun kar bohat dukh hua. Allah aap ko aur aap ke ghar walon ko sabar de. Is waqt apne ghar walon ke saath rahein.",
    urdu: "یہ سن کر بہت دکھ ہوا۔ اللہ آپ کو اور آپ کے گھر والوں کو صبر دے۔ اس وقت اپنے گھر والوں کے ساتھ رہیں۔",
  },
  family: {
    en: "I'm sorry to hear about this. Please take care of yourself and your family first.",
    roman: "Yeh sun kar afsos hua. Pehle apna aur apne ghar walon ka khayal rakhein.",
    urdu: "یہ سن کر افسوس ہوا۔ پہلے اپنا اور اپنے گھر والوں کا خیال رکھیں۔",
  },
  travel: {
    en: "Thanks for telling me, and have a safe journey.",
    roman: "Batane ka shukriya, aap ka safar khairiyat se guzre.",
    urdu: "بتانے کا شکریہ، آپ کا سفر خیریت سے گزرے۔",
  },
  work: {
    en: "That's understandable; work commitments come up.",
    roman: "Bilkul samajh sakti hoon, kaam ki masroofiyat ho jati hai.",
    urdu: "بالکل سمجھ سکتی ہوں، کام کی مصروفیت ہو جاتی ہے۔",
  },
  worry: {
    en: "It's completely normal to feel unsure at the start, and many beginners feel the same.",
    roman: "Shuru mein aisa mehsoos hona bilkul normal hai, bohat se naye log aisa hi mehsoos karte hain.",
    urdu: "شروع میں ایسا محسوس ہونا بالکل معمول کی بات ہے، بہت سے نئے لوگ ایسا ہی محسوس کرتے ہیں۔",
  },
  frustration: {
    en: "I'm sorry this has been frustrating, and I'd like to help.",
    roman: "Maazrat ke aap ko pareshani hui, main madad karna chahti hoon.",
    urdu: "معذرت کہ آپ کو پریشانی ہوئی، میں مدد کرنا چاہتی ہوں۔",
  },
  achievement: {
    en: "Congratulations, that's a wonderful achievement! Keep practising and building.",
    roman: "Bohat mubarak ho, yeh zabardast kamyabi hai! Practice jaari rakhein.",
    urdu: "بہت مبارک ہو، یہ زبردست کامیابی ہے! مشق جاری رکھیں۔",
  },
  celebration: {
    en: "Congratulations! That's lovely news, and I wish you and your family every happiness.",
    roman: "Bohat bohat mubarak ho! Aap ko aur aap ki family ko dher saari khushiyan milein.",
    urdu: "بہت بہت مبارک ہو! آپ کو اور آپ کی فیملی کو ڈھیر ساری خوشیاں ملیں۔",
  },
};

/** Added when the visitor also mentions wanting to join. It gives no date and reserves nothing. */
const WHEN_READY: Partial<Record<Situation, Lines>> = {
  medical: { en: "Whenever you're feeling better, we'll be happy to help you join.", roman: "Jab aap behtar mehsoos karein, hum khushi se join karne mein aap ki madad karenge.", urdu: "جب آپ بہتر محسوس کریں، ہم خوشی سے شامل ہونے میں آپ کی مدد کریں گے۔" },
  bereavement: { en: "The course can wait; I'm here whenever you're ready.", roman: "Course ki fikr na karein; jab aap tayyar hon, main yahan hoon.", urdu: "کورس کی فکر نہ کریں؛ جب آپ تیار ہوں، میں یہاں ہوں۔" },
  family: { en: "Whenever things settle down, we'll be happy to help you join.", roman: "Jab halaat behtar hon, hum khushi se join karne mein aap ki madad karenge.", urdu: "جب حالات بہتر ہوں، ہم خوشی سے شامل ہونے میں آپ کی مدد کریں گے۔" },
  travel: { en: "When you're back, we'll be happy to help you join.", roman: "Wapsi par hum khushi se join karne mein aap ki madad karenge.", urdu: "واپسی پر ہم خوشی سے شامل ہونے میں آپ کی مدد کریں گے۔" },
  hardship: { en: "If you'd like to talk about the course, I'm here.", roman: "Agar aap course ke baare mein baat karna chahein to main yahan hoon.", urdu: "اگر آپ کورس کے بارے میں بات کرنا چاہیں تو میں یہاں ہوں۔" },
  celebration: { en: "Whenever you're ready to join, we'll be happy to help.", roman: "Jab aap join karna chahein, hum khushi se madad karenge.", urdu: "جب آپ شامل ہونا چاہیں، ہم خوشی سے مدد کریں گے۔" },
};

const ABSENCE_OPENER: Lines = { en: "Thanks for letting me know.", roman: "Batane ka shukriya.", urdu: "بتانے کا شکریہ۔" };

/** The published facts about missing a class — nothing more is promised. */
const HOW_CAN_I_HELP: Lines = {
  en: "Could you tell me what happened? You can also reach AIDA Reception directly on +92 322 720 4898.",
  roman: "Bata dein ke kya masla hua? Aap AIDA Reception se seedha +92 322 720 4898 par bhi baat kar sakte hain.",
  urdu: "بتا دیں کہ کیا مسئلہ ہوا؟ آپ AIDA ریسپشن سے براہِ راست +92 322 720 4898 پر بھی بات کر سکتے ہیں۔",
};

export interface SituationalParts {
  /** The situation recognised, or "absence" when the visitor only mentions missing a class. */
  kind: Situation | "absence";
  opener: string;
  /** Facts to add for a missed class, if the visitor mentioned one. */
  absenceFacts: boolean;
  whenReady?: string;
  /** Used when a frustrated visitor hasn't said what is wrong. */
  fallback: string;
}

/** Caring wording for a message, or null when the visitor shares no situation. */
export function situationalParts(message: string, lang: ReplyLanguage): SituationalParts | null {
  const situation = detectSituation(message);
  const absent = mentionsAbsence(message) || needsCatchUp(message);
  if (!situation && !absent) return null;
  const opener = !situation ? ABSENCE_OPENER : situation === "medical" ? medicalOpener(normalise(message)) : OPENERS[situation];
  return {
    kind: situation ?? "absence",
    opener: opener[lang],
    absenceFacts: absent,
    whenReady: situation ? WHEN_READY[situation]?.[lang] : undefined,
    fallback: HOW_CAN_I_HELP[lang],
  };
}
