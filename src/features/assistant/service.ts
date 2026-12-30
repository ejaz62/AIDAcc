import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";

import { AssistantUnavailableError, type AiReply, type ChatTurn } from "./claude";
import { findProblem } from "./guard";
import { conversationLanguage, inVisitorsLanguage, isGreeting, type ReplyLanguage } from "./language";
import { approvedAnswers } from "./answers";
import { offlineAnswer, type AnswerSources } from "./offline";
import { detectEscalation, escalationReply } from "./escalation";
import { situationalParts } from "./situations";
import type { Channel } from "./channel";
import type { EnquiryCategory } from "@/features/enquiries/categories";

export const ASSISTANT_LIMITS = {
  messageMax: 1000,
  /** Visitor messages allowed per hashed IP in the window. */
  rateLimitMax: 20,
  rateLimitWindowMs: 10 * 60 * 1000,
  /** Messages kept in one conversation (user + assistant). */
  conversationMax: 40,
  /** Recent turns sent to the model as context. */
  historyTurns: 12,
} as const;

export const requestSchema = z.object({
  conversationId: z.string().regex(/^[a-z0-9]{20,40}$/i).optional().nullable(),
  message: z
    .string()
    .trim()
    .min(1, { error: "Please type a question." })
    .max(ASSISTANT_LIMITS.messageMax, { error: `Please keep questions under ${ASSISTANT_LIMITS.messageMax} characters.` }),
});

export type AssistantResult =
  | { ok: true; conversationId: string; reply: string; source: "ai" | "faq"; language: ReplyLanguage; handover?: { category: EnquiryCategory } }
  | { ok: false; status: 400 | 429; error: string };

export interface AssistantDeps {
  db: PrismaClient;
  ipHash: string;
  now: Date;
  /** Where the conversation takes place. Default: the website. */
  channel?: Channel;
  /** Knowledge-base sections and published FAQ used for FAQ-mode answers. */
  sources: AnswerSources;
  /** Null when AI answers are off for this visitor: approved answers are used. */
  ai: null | {
    generate: (history: ChatTurn[], channel?: Channel) => Promise<AiReply>;
    /** What the model was told, to check its reply against. */
    knowledge: string;
    /** Requests to the provider allowed per day, across all visitors. */
    dailyLimit: number;
  };
}

/**
 * How an answer was produced. "ai_held": the AI reply failed a check; "ai_failed": the provider did not
 * answer. In both cases the visitor got the approved answer. All three AI kinds count towards the daily limit.
 */
type StoredSource = "faq" | "ai" | "ai_held" | "ai_failed";
export const AI_SOURCES: StoredSource[] = ["ai", "ai_held", "ai_failed"];

export const aiRequestsToday = (db: PrismaClient, now: Date) =>
  db.assistantMessage.count({ where: { source: { in: AI_SOURCES }, createdAt: { gte: new Date(now.getTime() - 86_400_000) } } });

export interface Answer {
  reply: string;
  source: StoredSource;
  language: ReplyLanguage;
  handover: EnquiryCategory | null;
  /** An AI reply that was not shown, and why. */
  held?: { draft: string; reason: string };
}

/** Drops the visitor's own question when the model repeats it before answering. */
const withoutEcho = (reply: string, message: string) => (reply.startsWith(message) && reply.length > message.length ? reply.slice(message.length).trim() : reply);

/**
 * AIDA's AI Employee: decides the answer to one message. The website, WhatsApp and the acceptance test all
 * come through here, so instructions, knowledge, policies and checks exist once. It stores nothing.
 */
export async function answerMessage({ message, previousUserMessages, history, sources, ai, channel }: {
  message: string;
  /** Earlier visitor messages, so approved answers keep to the conversation's language and subject. */
  previousUserMessages: string[];
  /** The recent conversation, ending with this message. */
  history: ChatTurn[];
  sources: AnswerSources;
  ai: Pick<NonNullable<AssistantDeps["ai"]>, "generate" | "knowledge"> | null;
  channel?: Channel;
}): Promise<Answer> {
  const lang = conversationLanguage(message, previousUserMessages);
  const situation = situationalParts(message, lang);
  // Decisions for staff (refunds, payments, codes, Gmail changes, access, complaints): never answered by
  // the AI; a reviewed reply and a hand-over form are given instead. Someone who may be in danger is
  // answered as a person, whatever else the message asks for.
  const escalation = situation?.kind === "crisis" ? null : detectEscalation(message);
  const byRules = (): Pick<Answer, "reply" | "handover"> => {
    if (!escalation) {
      const answer = offlineAnswer(message, sources, { previousUserMessages });
      return { reply: answer.reply, handover: answer.handover ?? null };
    }
    // "I have paid": the approved answer explains who verifies it; other matters use the general wording.
    const approved = escalation === "PAYMENT" ? approvedAnswers(sources.sections).get("payment-check") : undefined;
    const text = approved ? (approved.text[lang] ?? approved.text.en) : escalationReply(escalation, lang);
    const caring = situation && ["bereavement", "medical", "family"].includes(situation.kind);
    return { reply: caring ? `${situation.opener}\n\n${text}` : text, handover: escalation };
  };

  // Staff matters and someone in danger always get the same reviewed reply; a plain hello needs no model.
  if (!ai || escalation || situation?.kind === "crisis" || (isGreeting(message) && previousUserMessages.length === 0)) return { ...byRules(), source: "faq", language: lang };
  try {
    const answer = await ai.generate(history, channel);
    const { reply, ok } = inVisitorsLanguage(withoutEcho(answer.text, message), lang);
    const reason = ok ? findProblem(reply, { knowledge: ai.knowledge, visitor: [...previousUserMessages, message] }) : "not in the visitor's language";
    if (!reason) return { reply, source: "ai", language: lang, handover: answer.handover };
    console.warn("[assistant] AI reply withheld:", reason);
    return { ...byRules(), source: "ai_held", language: lang, held: { draft: answer.text, reason } };
  } catch (err) {
    if (!(err instanceof AssistantUnavailableError)) throw err;
    console.error("[assistant] AI unavailable, using approved answers:", err.message);
    return { ...byRules(), source: "ai_failed", language: lang };
  }
}

/**
 * Handles one visitor message: validate, rate-limit, store, answer (AI with
 * offline fallback), store the answer. Never reveals internal errors.
 */
export async function handleAssistantMessage(raw: unknown, deps: AssistantDeps): Promise<AssistantResult> {
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, status: 400, error: parsed.error.issues[0]?.message ?? "Invalid request." };
  const { db, ipHash, now } = deps;
  const { message } = parsed.data;

  const since = new Date(now.getTime() - ASSISTANT_LIMITS.rateLimitWindowMs);
  const recent = await db.assistantMessage.count({
    where: { role: "user", createdAt: { gte: since }, conversation: { ipHash } },
  });
  if (recent >= ASSISTANT_LIMITS.rateLimitMax) {
    return { ok: false, status: 429, error: "You have sent a lot of questions in a short time. Please wait a few minutes." };
  }

  // Continue the visitor's own conversation, or start a new one.
  let conversation = parsed.data.conversationId
    ? await db.assistantConversation.findFirst({
        where: { id: parsed.data.conversationId, ipHash },
        include: { messages: { orderBy: { createdAt: "asc" }, select: { role: true, content: true } } },
      })
    : null;
  if (conversation && conversation.messages.length >= ASSISTANT_LIMITS.conversationMax) {
    return { ok: false, status: 400, error: "This conversation is full. Please start a new one." };
  }
  if (!conversation) {
    conversation = { ...(await db.assistantConversation.create({ data: { ipHash } })), messages: [] };
  }

  await db.assistantMessage.create({
    data: { conversationId: conversation.id, role: "user", content: message, source: "visitor" },
  });

  const history: ChatTurn[] = [
    ...conversation.messages.map((m) => ({ role: m.role as ChatTurn["role"], content: m.content })),
    { role: "user" as const, content: message },
  ].slice(-ASSISTANT_LIMITS.historyTurns);
  // The API requires the first message to be from the user.
  while (history.length && history[0].role !== "user") history.shift();

  const previousUserMessages = conversation.messages.filter((m) => m.role === "user").map((m) => m.content);
  const ai = deps.ai && (await aiRequestsToday(db, now)) < deps.ai.dailyLimit ? deps.ai : null;
  const { reply, source, handover, language } = await answerMessage({ message, previousUserMessages, history, sources: deps.sources, ai, channel: deps.channel });

  await db.assistantMessage.create({ data: { conversationId: conversation.id, role: "assistant", content: reply, source } });
  await db.assistantConversation.update({ where: { id: conversation.id }, data: { updatedAt: now } });
  return { ok: true, conversationId: conversation.id, reply, source: source === "ai" ? "ai" : "faq", language, ...(handover ? { handover: { category: handover } } : {}) };
}
