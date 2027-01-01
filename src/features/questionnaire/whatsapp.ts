import { createHmac, timingSafeEqual } from "node:crypto";
import { answerText, contactText, QUESTIONS, type StoredAnswers } from "./questions";
import { formatPkt } from "./service";

/*
 * Automatic WhatsApp messages through Meta's official WhatsApp Business Cloud API. AIDA starts the
 * conversation, so Meta requires an approved template; the answers are its variables.
 * Set-up steps, and the template text to register, are in DEPLOYMENT.md.
 */
type Env = Record<string, string | undefined>;

export const GRAPH_VERSION = "v27.0";
/** AIDA's own WhatsApp, where completed questionnaires arrive. */
const DEFAULT_RECIPIENT = "+92 322 720 4898";
export const DEFAULT_TEMPLATE = "aida_business_questionnaire";
const TIMEOUT_MS = 10_000;
/** Meta's limit for a template body, with the answers filled in. */
export const BODY_MAX = 1024;

export interface WhatsAppConfig {
  token: string;
  phoneNumberId: string;
  to: string;
  template: string;
  language: string;
}

export function whatsappConfig(env: Env = process.env): WhatsAppConfig | null {
  const token = env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId || !/^\d+$/.test(phoneNumberId)) return null;
  return { token, phoneNumberId, to: (env.WHATSAPP_NOTIFY_TO || DEFAULT_RECIPIENT).replace(/\D/g, ""), template: env.WHATSAPP_TEMPLATE_NAME || DEFAULT_TEMPLATE, language: env.WHATSAPP_TEMPLATE_LANGUAGE || "en" };
}
/** Without the webhook, WhatsApp can accept a message but AIDA never learns whether it arrived. */
export const receiptsConfigured = (env: Env = process.env) => Boolean(env.WHATSAPP_APP_SECRET && env.WHATSAPP_VERIFY_TOKEN);

/** The template exactly as it must be registered with Meta. {{1}} is the reference, {{2}} the time, {{3}} the contact person, then the ten answers. */
export const TEMPLATE_BODY = [
  "*New Business Questionnaire*",
  "Reference: {{1}}",
  "Received: {{2}}",
  "Contact: {{3}}",
  "",
  ...QUESTIONS.flatMap((q, i) => [`*${i + 1}. ${q.text}*`, `{{${i + 4}}}`]),
  "",
  "The complete record is in AIDA Admin, under Business Questionnaires.",
].join("\n");

export const renderTemplate = (values: string[]) => TEMPLATE_BODY.replace(/\{\{(\d+)\}\}/g, (_, n: string) => values[Number(n) - 1] ?? "");

const MORE = "… (more in Admin)";

/** The thirteen variables. Meta refuses line breaks and long gaps inside one, and a message over its limit. */
export function templateValues(a: StoredAnswers & { reference: string; createdAt: Date }): string[] {
  const values = [a.reference, formatPkt(a.createdAt), contactText(a), ...QUESTIONS.map((q) => answerText(a, q.id))].map((v) => v.replace(/\s+/g, " ").trim());
  for (;;) {
    const over = renderTemplate(values).length - BODY_MAX;
    if (over <= 0) return values;
    // Very long answers only: shorten the longest one and say where the rest is.
    // The reference, time and contact stay whole.
    const i = values.reduce((longest, v, n) => (n > 2 && v.length > values[longest].length ? n : longest), 3);
    const bare = values[i].endsWith(MORE) ? values[i].slice(0, -MORE.length) : values[i];
    values[i] = `${bare.slice(0, Math.max(10, bare.length - Math.min(over + MORE.length, 40))).trimEnd()}${MORE}`;
  }
}

/** What Meta needs to approve the template, with example values (not real people). */
export function templateDefinition(name = DEFAULT_TEMPLATE, language = "en") {
  const example = ["BQ-7K3PQM", "31 Dec 2026, 10:00 PKT", "Example Person, 0300 0000000", "Example Traders", "Retail", "Lahore, Pakistan", "Website, Instagram", "Personally", "Slow customer response", "WhatsApp AI Assistant", "10–30", "Within one month", "Business owner"];
  return { name, language, category: "UTILITY", components: [{ type: "BODY", text: TEMPLATE_BODY, example: { body_text: [example] } }] };
}

export class WhatsAppSendError extends Error {}

export interface WhatsAppSender {
  /** Returns WhatsApp's message id. That means accepted, not delivered. */
  send(values: string[], callbackData: string): Promise<string>;
}

export function createWhatsAppSender(config: WhatsAppConfig, fetcher: typeof fetch = fetch): WhatsAppSender {
  return {
    async send(values, callbackData) {
      let response: Response;
      try {
        response = await fetcher(`https://graph.facebook.com/${GRAPH_VERSION}/${config.phoneNumberId}/messages`, {
          method: "POST",
          headers: { authorization: `Bearer ${config.token}`, "content-type": "application/json" },
          signal: AbortSignal.timeout(TIMEOUT_MS),
          cache: "no-store",
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: config.to,
            type: "template",
            template: { name: config.template, language: { code: config.language }, components: [{ type: "body", parameters: values.map((text) => ({ type: "text", text })) }] },
            // Comes back with every delivery receipt, so a receipt finds its record even if it overtakes this reply.
            biz_opaque_callback_data: callbackData,
          }),
        });
      } catch (err) {
        throw new WhatsAppSendError(err instanceof Error && err.name === "TimeoutError" ? "WhatsApp did not answer in time" : "WhatsApp could not be reached");
      }
      const data = (await response.json().catch(() => null)) as { messages?: Array<{ id?: string }>; error?: { code?: number; message?: string } } | null;
      const id = data?.messages?.[0]?.id;
      if (response.ok && id) return id;
      throw new WhatsAppSendError(`WhatsApp refused the message (${data?.error?.code ?? response.status}): ${(data?.error?.message ?? "no reason given").replaceAll(config.token, "[key]")}`);
    },
  };
}

/** Null until the WhatsApp settings exist. */
export function getWhatsAppSender(): WhatsAppSender | null {
  const config = whatsappConfig();
  return config && createWhatsAppSender(config);
}

/** Meta signs every webhook with the app secret; anything else is refused. */
export function validSignature(rawBody: string, header: string | null, secret: string): boolean {
  const given = Buffer.from(header ?? "");
  const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export interface Receipt {
  messageId: string;
  status: "sent" | "delivered" | "read" | "failed";
  callbackData: string | null;
  error: string | null;
}

/** The delivery receipts in a webhook; everything else in it (such as incoming messages) is ignored. */
export function readReceipts(body: unknown): Receipt[] {
  type Raw = { id?: unknown; status?: unknown; biz_opaque_callback_data?: unknown; errors?: Array<{ code?: number; title?: string; error_data?: { details?: string } }> };
  const entries = (body as { entry?: Array<{ changes?: Array<{ value?: { statuses?: Raw[] } }> }> } | null)?.entry;
  if (!Array.isArray(entries)) return [];
  return entries
    .flatMap((e) => e?.changes ?? [])
    .flatMap((c) => c?.value?.statuses ?? [])
    .flatMap((s) => {
      if (typeof s?.id !== "string" || !["sent", "delivered", "read", "failed"].includes(String(s.status))) return [];
      const e = s.errors?.[0];
      return [{ messageId: s.id, status: s.status as Receipt["status"], callbackData: typeof s.biz_opaque_callback_data === "string" ? s.biz_opaque_callback_data : null, error: e ? `Not delivered (${e.code ?? "?"}): ${e.error_data?.details ?? e.title ?? "no reason given"}` : null }];
    });
}
