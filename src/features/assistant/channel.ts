import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { EnquiryCategory } from "@/features/enquiries/categories";
import type { ReplyLanguage } from "./language";

/*
 * WhatsApp uses the website's AI Employee (answerMessage in service.ts). Only what the reply looks like
 * differs, and it is all here: WhatsApp has no form to show, and its links need the full address.
 */
export type Channel = "website" | "whatsapp";

/** Off unless a long random key is set. The caller proves itself with "Authorization: Bearer <key>". */
export function channelAllowed(authorization: string | null, env: Record<string, string | undefined> = process.env): boolean {
  const key = env.ASSISTANT_CHANNEL_KEY ?? "";
  if (key.length < 32) return false;
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(authorization ?? ""), hash(`Bearer ${key}`));
}

export const channelRequestSchema = z.object({
  /** The caller's own private id for the customer, never a phone number. It is stored only as a salted hash. */
  contact: z.string().min(8).max(100),
  message: z.string(),
});

/** Added to the model's instructions, so that it does not mention a form the customer cannot see. */
export const channelNote = (channel: Channel = "website") =>
  channel === "whatsapp" ? "This conversation is on WhatsApp, not the website. There is no form here: when you set handover, do not mention a form; say that AIDA's staff can see the request in this chat.\n\n" : "";

const FORM = /\b(?:short form|form below|(?:neeche|neechay|niche|nichay)\b.{0,30}\bform)\b|نیچے.{0,40}فارم|فارم.{0,20}(?:پُر|پر) کر/i;
const STAFF_HERE: Record<ReplyLanguage, string> = {
  en: "AIDA's staff can see your request in this chat. You can also call AIDA Reception on +92 322 720 4898.",
  roman: "AIDA ka staff aap ki request isi chat mein dekh sakta hai. Aap AIDA Reception ko +92 322 720 4898 par call bhi kar sakte hain.",
  urdu: "AIDA کا عملہ آپ کی درخواست اسی چیٹ میں دیکھ سکتا ہے۔ آپ AIDA ریسپشن کو +92 322 720 4898 پر کال بھی کر سکتے ہیں۔",
};

export function forWhatsApp(reply: string, handover: EnquiryCategory | null | undefined, lang: ReplyLanguage, siteUrl: string): string {
  if (FORM.test(reply)) {
    const kept = reply.split(/(?<=[.!?؟۔])\s+|\n+/).filter((s) => s.trim() && !FORM.test(s)).join(" ");
    reply = handover ? `${kept}\n\n${STAFF_HERE[lang]}`.trim() : kept;
  }
  return reply.replace(/(?<![\w/.:])\/[a-z][a-z-]*(?:\/[a-z0-9-]+)*(?:#[\w-]+)?/g, (path) => `${siteUrl}${path}`);
}
