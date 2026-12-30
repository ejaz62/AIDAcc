import { z } from "zod";

/*
 * The ten approved questions of the Business Discovery Questionnaire, with their approved options and
 * selection rules. The form, the server check, WhatsApp, Admin and the AI Employee all read this list,
 * so the wording exists once. Do not change it without the owner's approval.
 */
export const OTHER = "Other";

interface Base {
  id: string;
  text: string;
  /** Short name for lists and search results. */
  short: string;
}
export interface TextQuestion extends Base {
  kind: "text";
  hint?: string;
  autoComplete: string;
}
export interface ChoiceQuestion extends Base {
  kind: "multiple" | "single";
  options: readonly string[];
  /** The answer field that holds what was typed for "Other". */
  other?: OtherField;
}
export type Question = TextQuestion | ChoiceQuestion;
export type OtherField = "industryOther" | "platformOther" | "handlingOther" | "challengeOther" | "solutionOther" | "roleOther";

export const INDUSTRIES = ["Retail", "Clothing & Fashion", "Restaurant & Food", "Real Estate", "Healthcare", "Education", "Professional Services", "Travel & Hospitality", "Manufacturing & Trading", OTHER] as const;
export const PLATFORMS = ["Website", "WhatsApp Business", "Instagram", "Facebook", "TikTok", "LinkedIn", "Google Business", "None", OTHER] as const;
export const HANDLING = ["Personally", "Customer service staff", "Sales team", "Reception team", "Chatbot", "Combination", OTHER] as const;
export const CHALLENGES = ["Too many enquiries", "Slow customer response", "Missing potential leads", "High operating costs", "Low sales conversion", "Poor online presence", "Repetitive tasks", "Poor follow-up", OTHER] as const;
export const SOLUTIONS = ["AI Website", "WhatsApp AI Assistant", "AI Customer Service Employee", "AI Sales Employee", "Lead Generation", "Business Automation", "AI Marketing", "AI Voice Assistant", "Need advice", OTHER] as const;
export const DAILY_ENQUIRIES = ["Under 10", "10–30", "31–50", "51–100", "101–250", "Over 250", "Not sure"] as const;
export const TIMEFRAMES = ["Immediately", "Within 1–2 weeks", "Within one month", "Within 3 months", "Just exploring"] as const;
export const ROLES = ["Business owner", "CEO / Managing Director", "Director / Partner", "Manager", "Authorised decision-maker", "Researching for management", OTHER] as const;

export const QUESTIONS = [
  { id: "businessName", kind: "text", text: "What is your business name?", short: "Business name", autoComplete: "organization" },
  { id: "industries", kind: "multiple", text: "Which industry is your business in?", short: "Industry", options: INDUSTRIES, other: "industryOther" },
  { id: "location", kind: "text", text: "Where is your business located?", short: "Location", hint: "City and country", autoComplete: "off" },
  { id: "platforms", kind: "multiple", text: "Which online platforms do you use?", short: "Online platforms", options: PLATFORMS, other: "platformOther" },
  { id: "enquiryHandling", kind: "multiple", text: "How do you handle customer enquiries?", short: "Enquiry handling", options: HANDLING, other: "handlingOther" },
  { id: "challenges", kind: "multiple", text: "What are your biggest business challenges?", short: "Challenges", options: CHALLENGES, other: "challengeOther" },
  { id: "solutions", kind: "multiple", text: "Which AI solutions interest you?", short: "AI solutions", options: SOLUTIONS, other: "solutionOther" },
  { id: "dailyEnquiries", kind: "single", text: "How many enquiries do you receive daily?", short: "Daily enquiries", options: DAILY_ENQUIRIES },
  { id: "timeframe", kind: "single", text: "When do you want to implement AI?", short: "Timeframe", options: TIMEFRAMES },
  { id: "roles", kind: "multiple", text: "What is your role?", short: "Role", options: ROLES, other: "roleOther" },
] as const satisfies readonly Question[];

/**
 * Whom AIDA should call back. Kept outside QUESTIONS on purpose: the ten approved questions, their order
 * and their numbers do not change.
 */
export const CONTACT_FIELDS = [
  { id: "contactName", label: "Your name", short: "Name", type: "text", inputMode: "text", autoComplete: "name", max: 120, optional: false },
  { id: "contactPhone", label: "WhatsApp or mobile number", short: "WhatsApp / mobile", type: "tel", inputMode: "tel", autoComplete: "tel", max: 30, optional: false },
  { id: "contactEmail", label: "Email", short: "Email", type: "email", inputMode: "email", autoComplete: "email", max: 254, optional: true },
] as const;
export type ContactId = (typeof CONTACT_FIELDS)[number]["id"];
export type FieldId = QuestionId | ContactId;

export type QuestionId = (typeof QUESTIONS)[number]["id"];

const text = (max: number, error: string) => z.string({ error }).trim().min(2, { error }).max(max, { error: `Please use no more than ${max} characters.` });
const many = <const T extends readonly [string, ...string[]]>(options: T) =>
  z
    .array(z.enum(options), { error: "Please choose at least one answer." })
    .min(1, { error: "Please choose at least one answer." })
    .max(options.length)
    // Stored once each, in the order of the questionnaire.
    .transform((chosen) => options.filter((o) => (chosen as string[]).includes(o)));
const one = <const T extends readonly [string, ...string[]]>(options: T) => z.enum(options, { error: "Please choose one answer." });
const other = z.string().trim().max(200, { error: "Please use no more than 200 characters." }).nullish();

const PHONE_MISSING = "Please enter a WhatsApp or mobile number, for example 0300 1234567 or +92 300 1234567.";
const OTHER_MISSING = "Please write your answer for “Other”.";

export const answersSchema = z
  .object({
    businessName: text(150, "Please enter your business name."),
    industries: many(INDUSTRIES),
    industryOther: other,
    location: text(150, "Please enter your city and country."),
    platforms: many(PLATFORMS),
    platformOther: other,
    enquiryHandling: many(HANDLING),
    handlingOther: other,
    challenges: many(CHALLENGES),
    challengeOther: other,
    solutions: many(SOLUTIONS),
    solutionOther: other,
    dailyEnquiries: one(DAILY_ENQUIRIES),
    timeframe: one(TIMEFRAMES),
    roles: many(ROLES),
    roleOther: other,
    contactName: text(120, "Please enter your name."),
    contactPhone: z
      .string({ error: PHONE_MISSING })
      .trim()
      .max(30, { error: PHONE_MISSING })
      .regex(/^\+?[\d\s().-]+$/, { error: PHONE_MISSING })
      .refine((v) => /^\d{7,15}$/.test(v.replace(/\D/g, "")), { error: PHONE_MISSING }),
    contactEmail: z
      .string()
      .trim()
      .toLowerCase()
      .max(254)
      .nullish()
      .transform((v) => v || null)
      .refine((v) => v === null || z.email().safeParse(v).success, { error: "Please check the email address, or leave it empty." }),
  })
  .superRefine((a, ctx) => {
    for (const q of QUESTIONS) {
      if (!("other" in q)) continue;
      if ((a[q.id] as string[]).includes(OTHER) && !a[q.other]) ctx.addIssue({ code: "custom", path: [q.id], message: OTHER_MISSING });
    }
  })
  // Text typed before "Other" was unticked is not an answer.
  .transform((a) => {
    const clean = { ...a };
    for (const q of QUESTIONS) if ("other" in q) clean[q.other] = (a[q.id] as string[]).includes(OTHER) ? a[q.other] : null;
    return clean as Omit<typeof clean, OtherField> & Record<OtherField, string | null>;
  });
export type Answers = z.output<typeof answersSchema>;

/** The answers as read back from the database. */
export type StoredAnswers = { contactName: string; contactPhone: string; contactEmail: string | null; businessName: string; location: string; dailyEnquiries: string; timeframe: string } & Record<"industries" | "platforms" | "enquiryHandling" | "challenges" | "solutions" | "roles", string[]> & Record<OtherField, string | null>;

/** One message per question or contact detail that still needs an answer. */
export function fieldErrors(error: z.ZodError, raw: unknown): Partial<Record<FieldId, string>> {
  const found: Partial<Record<FieldId, string>> = {};
  // The schema compares fields only once each is valid by itself; the customer should see everything at once.
  const given = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  for (const q of QUESTIONS) {
    if (!("other" in q)) continue;
    const chosen = given[q.id];
    if (Array.isArray(chosen) && chosen.includes(OTHER) && !String(given[q.other] ?? "").trim()) found[q.id] = OTHER_MISSING;
  }
  for (const issue of error.issues) {
    const field = String(issue.path[0] ?? "");
    const q = QUESTIONS.find((x) => x.id === field || ("other" in x && x.other === field));
    const id = q?.id ?? CONTACT_FIELDS.find((c) => c.id === field)?.id;
    if (id) found[id] ??= issue.message;
  }
  return found;
}

/** What the customer answered to one question, as separate items in their own choice of options and words. */
export function answerItems(a: StoredAnswers, id: QuestionId): string[] {
  const q = QUESTIONS.find((x) => x.id === id)!;
  const value = a[id];
  if (!Array.isArray(value)) return [value];
  return value.map((v) => (v === OTHER && "other" in q && a[q.other] ? `Other: ${a[q.other]}` : v));
}
export const answerText = (a: StoredAnswers, id: QuestionId) => answerItems(a, id).join(", ");
export const contactText = (a: StoredAnswers) => [a.contactName, a.contactPhone, a.contactEmail].filter(Boolean).join(", ");
