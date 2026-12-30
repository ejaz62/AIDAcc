import { AssistantUnavailableError, parseReply, REPLY_SCHEMA, type AiReply, type AiUsage, type ChatTurn } from "./claude";
import { channelNote, type Channel } from "./channel";
import { ASSISTANT_INSTRUCTIONS } from "./knowledge";
import { languageNote } from "./language";
import { withoutPersonalDetails } from "./privacy";

/*
 * AI services with a free allowance and no payment card. Checked on 30 December 2026:
 *
 * OpenRouter, z-ai/glm-5.3:free: 50 requests a day, 20 a minute. Its only free host (Decart) is on
 *   OpenRouter's zero-data-retention list. Every request also demands that, and a price of zero, so a
 *   change on their side makes the request fail (and the approved answers take over) rather than cost
 *   money or expose chats. Other free models there may keep or train on what is sent.
 * Groq, openai/gpt-oss-120b: 100 requests a day, 10 a minute, 8,000 tokens a minute. Not kept by default
 *   and never used for training under its services agreement. An account without a card cannot be charged.
 * Google, gemini-3.5-flash-lite: FOR THE ACCEPTANCE TEST ONLY. Google may use free requests to improve its products
 *   and have people read them, so the website never uses it (see aiProviders). Free only while the key's project has
 *   no billing set up; Google confirmed "Free Tier" for ours on 30 December 2026.
 */
export type FreeProvider = "openrouter" | "groq" | "google-test";

export const FREE_MODELS: Record<FreeProvider, { url: string; model: string; shortKnowledge: boolean; perMinute: number; extra: object }> = {
  openrouter: {
    url: "https://openrouter.ai/api/v1/chat/completions",
    model: "z-ai/glm-5.3:free",
    shortKnowledge: false,
    perMinute: 20,
    extra: {
      reasoning: { effort: "low", exclude: true },
      provider: { zdr: true, data_collection: "deny", require_parameters: true, max_price: { prompt: 0, completion: 0 } },
    },
  },
  groq: {
    url: "https://api.groq.com/openai/v1/chat/completions",
    model: "openai/gpt-oss-120b",
    shortKnowledge: true,
    perMinute: 10,
    extra: { reasoning_effort: "low", include_reasoning: false },
  },
  "google-test": {
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    model: "gemini-3.5-flash-lite",
    shortKnowledge: false,
    perMinute: 10,
    extra: { reasoning_effort: "low" },
  },
};

interface Completion {
  choices?: Array<{ finish_reason?: string; message?: { content?: string | null } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number; prompt_tokens_details?: { cached_tokens?: number } | null };
}

interface Options {
  key: string;
  waitMs: number;
  onUsage?: (usage: AiUsage) => void;
  fetch?: typeof globalThis.fetch;
  channel?: Channel;
}

/** Same contract as the Claude version: a checked-format reply, or AssistantUnavailableError. */
export async function askFreeModel(provider: FreeProvider, knowledge: string, history: ChatTurn[], options: Options): Promise<AiReply> {
  const { url, model, extra } = FREE_MODELS[provider];
  const started = Date.now();
  let data: Completion;
  try {
    const response = await (options.fetch ?? fetch)(url, {
      method: "POST",
      headers: { authorization: `Bearer ${options.key}`, "content-type": "application/json" },
      signal: AbortSignal.timeout(options.waitMs),
      cache: "no-store",
      body: JSON.stringify({
        model,
        ...extra,
        max_tokens: 1500,
        response_format: { type: "json_schema", json_schema: { name: "reply", strict: true, schema: REPLY_SCHEMA } },
        messages: [
          { role: "system", content: `${ASSISTANT_INSTRUCTIONS}\n\n<reference_material>\n${knowledge}\n</reference_material>\n\n${channelNote(options.channel)}${languageNote(history.filter((t) => t.role === "user").map((t) => t.content))}` },
          ...history.map((t) => ({ role: t.role, content: t.role === "user" ? withoutPersonalDetails(t.content) : t.content })),
        ],
      }),
    });
    // The body may repeat the question, so only the status is reported.
    if (!response.ok) throw new AssistantUnavailableError(response.status === 429 ? "Free allowance used up (429)" : `Provider error ${response.status}`);
    data = (await response.json()) as Completion;
  } catch (err) {
    if (err instanceof AssistantUnavailableError) throw err;
    throw new AssistantUnavailableError(err instanceof Error ? err.name : "Unknown error");
  }
  const cacheReadTokens = data?.usage?.prompt_tokens_details?.cached_tokens ?? 0;
  options.onUsage?.({
    model,
    ms: Date.now() - started,
    inputTokens: (data?.usage?.prompt_tokens ?? 0) - cacheReadTokens,
    outputTokens: data?.usage?.completion_tokens ?? 0,
    cacheWriteTokens: 0,
    cacheReadTokens,
    usd: data?.usage?.cost ?? 0,
  });
  const choice = data?.choices?.[0];
  if (choice?.finish_reason !== "stop") throw new AssistantUnavailableError(`Stopped: ${choice?.finish_reason ?? "no answer"}`);
  return parseReply(choice.message?.content ?? "");
}
