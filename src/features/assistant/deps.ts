import "server-only";
import { getDb } from "@/lib/db";
import { getKnowledgeSections, getPublishedFaq, getPublishedProgrammes, getSiteDetails } from "@/features/content/queries";
import { PROGRAMME_SLUG } from "@/content/programme-facts";
import { complete } from "./ai";
import { dailyAiLimit } from "./claude";
import { buildRegister, type KnowledgeRegister } from "./register";
import type { AssistantDeps } from "./service";

/** The approved knowledge as published now, with anything that disagrees left out. */
export async function currentRegister(): Promise<KnowledgeRegister> {
  const [programmes, faq, sections] = await Promise.all([getPublishedProgrammes(), getPublishedFaq(), getKnowledgeSections()]);
  // AIDA's own programme is in the register; other published programmes are found by searching.
  return buildRegister({ sections, faq, programmes: programmes.filter((p) => p.slug !== PROGRAMME_SLUG) });
}

/** The one set of knowledge, AI service and limits behind every channel. Null when the assistant is switched off. */
export async function assistantDeps(useAi: boolean): Promise<Omit<AssistantDeps, "ipHash"> | null> {
  const [details, register] = await Promise.all([getSiteDetails(), currentRegister()]);
  if (!details.assistantEnabled) return null;
  return {
    db: getDb(),
    now: new Date(),
    register,
    ai: useAi ? { dailyLimit: dailyAiLimit(), complete: (request) => complete(request, { onUsage: (u) => console.info("[assistant] AI usage", request.name, JSON.stringify(u)) }) } : null,
  };
}
