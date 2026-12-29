import type { PrismaClient } from "@/generated/prisma/client";
import { aiRequestsToday } from "./service";

/** Headline numbers for the admin Assistant page. */
export async function getAssistantStats(db: PrismaClient, now = new Date()) {
  const since = new Date(now.getTime() - 30 * 86_400_000);
  const ai30 = (source: string) => db.assistantMessage.count({ where: { source, createdAt: { gte: since } } });
  const [total, questions30, aiAnswers30, aiHeld30, aiFailed30, aiToday] = await Promise.all([
    db.assistantConversation.count(),
    db.assistantMessage.count({ where: { role: "user", createdAt: { gte: since } } }),
    ai30("ai"),
    ai30("ai_held"),
    ai30("ai_failed"),
    aiRequestsToday(db, now),
  ]);
  return { total, questions30, aiAnswers30, aiHeld30, aiFailed30, aiToday };
}
