import "server-only";
import { getDb } from "@/lib/db";
import { getKnowledgeSections, getPublishedFaq, getPublishedProgrammes, getSiteDetails } from "@/features/content/queries";
import { generateReply } from "./ai";
import { dailyAiLimit } from "./claude";
import { buildKnowledge, buildShortKnowledge } from "./knowledge";
import type { AssistantDeps } from "./service";

/** The one set of published knowledge, AI service and limits behind every channel. Null when the assistant is switched off. */
export async function assistantDeps(useAi: boolean): Promise<Omit<AssistantDeps, "ipHash"> | null> {
  const [site, programmes, faq, sections] = await Promise.all([getSiteDetails(), getPublishedProgrammes(), getPublishedFaq(), getKnowledgeSections()]);
  if (!site.assistantEnabled) return null;
  const knowledge = buildKnowledge({ programmes, site, faq, sections });
  return {
    db: getDb(),
    now: new Date(),
    sources: { faq, sections },
    ai: useAi
      ? {
          knowledge,
          dailyLimit: dailyAiLimit(),
          generate: (history, channel) =>
            generateReply({ full: knowledge, short: buildShortKnowledge(sections) }, history, { channel, onUsage: (u) => console.info("[assistant] AI usage", JSON.stringify(u)) }),
        }
      : null,
  };
}
