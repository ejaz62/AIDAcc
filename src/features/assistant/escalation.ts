import type { EnquiryCategory } from "@/features/enquiries/categories";
import { normalise, type ReplyLanguage } from "./language";

/*
 * Human escalation. Ask AIDA answers routine questions, but some requests need a
 * decision by AIDA staff: refunds, payment checks, lost codes, Gmail changes,
 * access problems, complaints and special requests. For these the assistant does
 * not answer or promise anything; it offers a short form that creates a real
 * enquiry for staff. Questions *about* a policy ("Is the fee refundable?") are
 * still answered from the knowledge base.
 */

const REFUND = /\b(refund|money back|fee back|my money|paise|paisay|pese|fee|fees)\b|ریفنڈ|رقم|پیسے|فیس/;
const REQUEST_CUES = new RegExp(
  [
    String.raw`\b(i want|i wanna|i would like|i d like|i need|i am requesting|i m requesting|i request|please refund|please return|please give|give me|return my|send my|process my|apply for|claim)\b`,
    String.raw`\b(chahiye|chahie|chahta|chahti|chahte|wapas kar do|wapas kardo|wapas kar dein|wapas karein|wapas karo|wapis kar|lotado|lauta do|dilwa|de dein|de do)\b`,
    "چاہیے|چاہتا|چاہتی|واپس کر دیں|واپس کریں|واپس کرو|لوٹا دیں",
  ].join("|"),
);

const RULES: Array<{ category: EnquiryCategory; test: (t: string) => boolean }> = [
  {
    category: "CODE",
    test: (t) =>
      !/\bsource code\b/.test(t) &&
      /\bcode\b|کوڈ/.test(t) &&
      /\b(lost|lose|forgot|forgotten|misplaced|didn t (get|receive)|did not (get|receive)|haven t (got|received)|have not (got|received)|not received|never (got|received)|wrong|incorrect|invalid|expired|not working|doesn t work|does not work|isn t working|won t work|rejected|not accepted|nahi mila|nahin mila|nai mila|kaam nahi|kam nahi|nahi chal|ghalat|galat)\b|نہیں ملا|کام نہیں|غلط/.test(t),
  },
  {
    category: "EMAIL_CHANGE",
    test: (t) =>
      /\b(change|update|correct|replace|switch)\b.{0,25}\b(e ?mail|gmail|email address|google account)\b/.test(t) ||
      /\b(e ?mail|gmail)\b.{0,20}\b(change|badal|badalna|tabdeel|galat|ghalat|wrong)\b/.test(t) ||
      /\b(wrong|different|another|new) (e ?mail|gmail|google account)\b/.test(t) ||
      /ای میل.{0,15}(تبدیل|بدل|غلط)/.test(t),
  },
  {
    category: "PAYMENT",
    test: (t) =>
      /\b(i (have )?paid|i made (the |a )?payment|i ve paid|i sent (the )?(payment|money|fee)|payment (is |was )?(not|still|pending|failed|stuck|missing)|verify my payment|confirm my payment|payment (verification|confirmation)|paid but|charged twice|double (charged|payment|paid)|payment kar (di|dee|dia|diya)|payment kardi|paise bhej (diye|diya|di)|fee (jama|jamaa) (kar|kara) (di|dee|diya|chuka|chuki))\b/.test(t) ||
      /ادائیگی کر دی|فیس جمع کر|پیسے بھیج دیے/.test(t),
  },
  {
    category: "ACCESS",
    test: (t) =>
      /\b(can t|cannot|can not|unable to|not able to|couldn t) (access|open|see|enter|get into)\b.{0,20}\b(course|portal|account|recording|recordings|class material|materials|lessons)\b/.test(t) ||
      /\b(access (has been |was )?(revoked|removed|denied|blocked|lost)|lost (my )?access|someone (else )?(used|is using|has|took) my (code|account)|account (hacked|blocked|disabled|locked)|course nahi khul|access nahi)\b/.test(t),
  },
  { category: "COMPLAINT", test: (t) => /\b(complain|complaint|complaints|complaining|shikayat|shikayet)\b|شکایت/.test(t) },
  {
    category: "SPECIAL",
    test: (t) =>
      /\b(special (admission|request|case|permission|consideration)|make an exception|exception for me|late admission|after the deadline|join (in )?(the )?middle of|mid batch|midway)\b/.test(t),
  },
  {
    category: "OTHER",
    test: (t) =>
      // Records only staff can change: attendance and certificates.
      /\b(mark|correct|fix|update|change)\b.{0,15}\b(attendance|me present)\b|\b(attendance|haa?ziri|hazri)\b.{0,12}\b(laga|lga|mark)\b|\b(issue|approve|confirm|release) (me )?(my|the|a) certificate\b/.test(t) ||
      /\bcertificate (jaa?ri|issue|confirm) (kar|kr)\w*/.test(t) ||
      /حاضری.{0,8}لگا|سرٹیفکیٹ (جاری|کنفرم) کر/.test(t) ||
      /\b(talk|speak|chat) (to|with) (a |an )?(human|person|real person|staff|admin|administrator|someone|manager|team)\b|\b(insaan|banda) se baat\b/.test(t),
  },
];

/** The kind of staff help a message needs, or null when the assistant can answer it. */
export function detectEscalation(message: string): EnquiryCategory | null {
  const t = normalise(message).replace(/'/g, " ");
  if (REFUND.test(t) && /\b(refund|money back|fee back|wapas|wapis)\b|ریفنڈ|واپس/.test(t) && REQUEST_CUES.test(t) && !/\b(policy|if|agar|what happens|kya hoga)\b|اگر|پالیسی/.test(t)) {
    return "REFUND";
  }
  for (const rule of RULES) if (rule.test(t)) return rule.category;
  return null;
}

const TOPIC: Record<EnquiryCategory, Record<ReplyLanguage, string>> = {
  REFUND: { en: "refund requests", roman: "refund ki darkhwast", urdu: "ریفنڈ کی درخواست" },
  PAYMENT: { en: "payment checks", roman: "payment ki tasdeeq", urdu: "ادائیگی کی تصدیق" },
  CODE: { en: "activation codes", roman: "activation code", urdu: "ایکٹیویشن کوڈ" },
  EMAIL_CHANGE: { en: "changes to a registered Gmail address", roman: "registered Gmail address ki tabdeeli", urdu: "رجسٹرڈ جی میل ایڈریس کی تبدیلی" },
  ACCESS: { en: "course access problems", roman: "course access ke masail", urdu: "کورس تک رسائی کے مسائل" },
  COMPLAINT: { en: "complaints", roman: "shikayat", urdu: "شکایت" },
  SPECIAL: { en: "special admission requests", roman: "khaas admission ki darkhwast", urdu: "خصوصی داخلے کی درخواست" },
  OTHER: { en: "this request", roman: "yeh darkhwast", urdu: "یہ درخواست" },
};

/** What the assistant says when it hands a request to staff. It promises nothing. */
export function escalationReply(category: EnquiryCategory, lang: ReplyLanguage): string {
  const topic = TOPIC[category][lang];
  if (lang === "roman") {
    return `Is ke liye AIDA staff ki madad zaroori hai — ${topic} ka faisla main khud nahi kar sakti. Neeche diya gaya chhota sa form bhar dein; aap ki darkhwast is chat ke saath AIDA team tak pahunch jayegi. Aap AIDA Reception se bhi rabta kar sakte hain: /contact`;
  }
  if (lang === "urdu") {
    return `اس کے لیے AIDA اسٹاف کی مدد ضروری ہے — ${topic} کا فیصلہ میں خود نہیں کر سکتی۔ نیچے دیا گیا مختصر فارم پُر کریں؛ آپ کی درخواست اس چیٹ کے ساتھ AIDA ٹیم تک پہنچ جائے گی۔ آپ AIDA ریسیپشن سے بھی رابطہ کر سکتے ہیں: /contact`;
  }
  return `This needs help from an AIDA staff member — I can't decide ${topic} myself. Please fill in the short form below and I'll pass your request, together with this chat, to AIDA's team. You can also contact AIDA Reception: /contact`;
}
