/*
 * "Why are you learning AI?" — Ask AIDA's first question to a new visitor.
 * Knowing the goal (a job, their own business, or freelancing / client work) lets the
 * assistant explain the parts of the course that matter to that visitor, then point them
 * to the next step (WhatsApp Reception or the admission form).
 *
 * Every reply uses only published facts (curriculum, certificate, source code, no coding
 * needed). Never promise jobs, clients or income.
 */

import type { ReplyLanguage } from "./language";

export type Goal = "job" | "business" | "clients";

export const GOAL_QUESTION = "Are you learning AI for a job, for your own business, or to work for clients (freelancing)?";

/** Quick-reply buttons under the greeting: label shown, message sent. */
export const GOAL_CHOICES: ReadonlyArray<{ goal: Goal; label: string; message: string }> = [
  { goal: "job", label: "For a job / career", message: "I'm learning AI for a job" },
  { goal: "business", label: "For my own business", message: "I'm learning AI for my own business" },
  { goal: "clients", label: "For freelancing / clients", message: "I'm learning AI for freelancing and client work" },
];

const PATTERNS: Record<Goal, RegExp> = {
  clients: /\b(freelanc\w*|client work|clients?|fiverr|upwork)\b|فری\s?لانس|کلائنٹ/i,
  business: /\b(my (own )?business|own business|for (my )?business|apn[aie] (business|karobar|kaarobar|dukaan|shop)|karobar|kaarobar)\b|کاروبار|بزنس/i,
  job: /\b(for a job|a job|my job|career|naukri|nokri|employment)\b|نوکری|ملازمت/i,
};

/**
 * The visitor's goal when the message states one ("I'm learning AI for my business").
 * Questions ("Will this help me get a job?") are left to the normal answers.
 */
export function detectGoal(message: string): Goal | null {
  if (/[?؟]/.test(message) || message.length > 120) return null;
  // A goal is stated ("I'm learning AI for…") or given as a short answer ("freelancing"); "I have a job" is neither.
  const states = /\b(learn\w*|se+kh\w*|si+kh\w*|for (a|my|freelanc\w*|client\w*)|ke liye)\b|سیکھ|کے لیے/i.test(message);
  if (!states && message.trim().split(/\s+/).length > 3) return null;
  for (const goal of ["clients", "business", "job"] as const) {
    if (PATTERNS[goal].test(message)) return goal;
  }
  return null;
}

const NEXT: Record<ReplyLanguage, string> = {
  en: "Next step: message AIDA Reception on WhatsApp (+92 322 720 4898) with any questions, or apply online at /admission.",
  roman: "Agla qadam: AIDA Reception ko WhatsApp karein (+92 322 720 4898), ya online apply karein: /admission",
  urdu: "اگلا قدم: AIDA ریسپشن کو واٹس ایپ کریں (+92 322 720 4898)، یا آن لائن درخواست دیں: /admission",
};

const REPLIES: Record<Goal, Record<ReplyLanguage, string>> = {
  job: {
    en: "Great goal! The course gives you practical skills you can use at work: Claude and AI tools, building websites with AI, AI agents and everyday AI automation. You build real projects, keep your source code to show employers, and can use them in your portfolio. AIDA doesn't guarantee a job.",
    roman: "Behtareen maqsad! Course mein aap woh practical skills seekhte hain jo kaam mein kaam aati hain: Claude aur AI tools, AI se websites banana, AI agents aur rozmarra ki AI automation. Aap asli projects banate hain, apna source code apne paas rakhte hain jo aap employers ko dikha sakte hain. AIDA naukri ki guarantee nahi deta.",
    urdu: "بہترین مقصد! کورس میں آپ وہ عملی مہارتیں سیکھتے ہیں جو کام میں مدد دیتی ہیں: Claude اور AI ٹولز، AI کے ذریعے ویب سائٹس بنانا، AI ایجنٹس اور روزمرہ کی AI آٹومیشن۔ آپ حقیقی پروجیکٹس بناتے ہیں، اپنا سورس کوڈ اپنے پاس رکھتے ہیں جو آپ آجروں کو دکھا سکتے ہیں۔ AIDA ملازمت کی ضمانت نہیں دیتی۔",
  },
  business: {
    en: "Great — the course is very practical for business owners. You learn to build a website for your business with AI, a WhatsApp AI assistant that answers customer questions 24/7 and passes difficult ones to you, and simple AI automation for repetitive work. No coding is needed.",
    roman: "Zabardast — yeh course business owners ke liye bohat practical hai. Aap AI se apne business ki website banana seekhte hain, WhatsApp AI assistant jo 24/7 customers ke sawalon ke jawab de aur mushkil sawal aap tak pohanchaye, aur bar bar hone wale kaam ke liye AI automation. Coding ki zaroorat nahi.",
    urdu: "زبردست — یہ کورس کاروباری افراد کے لیے بہت عملی ہے۔ آپ AI کے ذریعے اپنے کاروبار کی ویب سائٹ بنانا سیکھتے ہیں، واٹس ایپ AI اسسٹنٹ جو 24/7 گاہکوں کے سوالوں کے جواب دے اور مشکل سوال آپ تک پہنچائے، اور بار بار ہونے والے کام کے لیے AI آٹومیشن۔ کوڈنگ کی ضرورت نہیں۔",
  },
  clients: {
    en: "Good choice. The course covers skills businesses look for: building and publishing websites with AI, and setting up AI agents and WhatsApp AI employees. You keep your project files and source code, so you can use them as your portfolio.",
    roman: "Acha intikhab. Course mein woh skills hain jin ki businesses ko zaroorat hoti hai: AI se websites banana aur online publish karna, aur AI agents aur WhatsApp AI employees set up karna. Aap apni project files aur source code apne paas rakhte hain, jinhein aap portfolio ke taur par istemal kar sakte hain.",
    urdu: "اچھا انتخاب۔ کورس میں وہ مہارتیں شامل ہیں جن کی کاروباروں کو ضرورت ہوتی ہے: AI کے ذریعے ویب سائٹس بنانا اور آن لائن شائع کرنا، اور AI ایجنٹس اور واٹس ایپ AI ملازمین سیٹ اپ کرنا۔ آپ اپنی پروجیکٹ فائلز اور سورس کوڈ اپنے پاس رکھتے ہیں، جنہیں آپ پورٹ فولیو کے طور پر استعمال کر سکتے ہیں۔",
  },
};

export function goalReply(goal: Goal, lang: ReplyLanguage): string {
  return `${REPLIES[goal][lang]}\n\n${NEXT[lang]}`;
}
