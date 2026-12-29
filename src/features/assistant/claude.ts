import Anthropic from "@anthropic-ai/sdk";
import { ENQUIRY_CATEGORIES, type EnquiryCategory } from "@/features/enquiries/categories";
import { ASSISTANT_INSTRUCTIONS } from "./knowledge";
import { withoutPersonalDetails } from "./privacy";

/** Models the assistant may use, with prices in USD per million tokens (for cost reports). */
export const ASSISTANT_MODELS = {
  "claude-opus-5-6": { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 },
  "claude-sonnet-5-6": { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 },
} as const;
export type AssistantModel = keyof typeof ASSISTANT_MODELS;
export const DEFAULT_MODEL: AssistantModel = "claude-opus-5-6";

type Env = Record<string, string | undefined>;

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AiReply {
  text: string;
  /** The kind of staff help the model judged this message to need. */
  handover: EnquiryCategory | null;
}

export interface AiUsage {
  model: AssistantModel;
  ms: number;
  inputTokens: number;
  outputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  usd: number;
}

export class AssistantUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssistantUnavailableError";
  }
}

/** True when an Anthropic API key is configured (ANTHROPIC_API_KEY). */
export function isAiConfigured(env: Env = process.env): boolean {
  return Boolean(env.ANTHROPIC_API_KEY);
}

export type AiMode = "off" | "staff" | "on";
/**
 * Who gets AI answers (ASSISTANT_AI). Off unless switched on deliberately, so adding a key alone
 * changes nothing. "staff": only people signed in to the admin panel, to try it on the live site.
 */
export function aiMode(env: Env = process.env): AiMode {
  if (!isAiConfigured(env)) return "off";
  return env.ASSISTANT_AI === "on" || env.ASSISTANT_AI === "staff" ? env.ASSISTANT_AI : "off";
}

export function assistantModel(env: Env = process.env): AssistantModel {
  const wanted = env.ASSISTANT_MODEL ?? "";
  return Object.hasOwn(ASSISTANT_MODELS, wanted) ? (wanted as AssistantModel) : DEFAULT_MODEL;
}

/** AI replies allowed per day (ASSISTANT_DAILY_AI_LIMIT); after that the approved answers are used. Bounds the cost. */
export function dailyAiLimit(env: Env = process.env): number {
  const n = Number(env.ASSISTANT_DAILY_AI_LIMIT);
  return env.ASSISTANT_DAILY_AI_LIMIT && Number.isInteger(n) && n >= 0 ? n : 150;
}

let client: Anthropic | undefined;
const getClient = () => (client ??= new Anthropic({ timeout: 15_000, maxRetries: 1 }));
/** The visitor waits at most this long, retry included, before the approved answers take over. */
const TOTAL_WAIT_MS = 20_000;

const REPLY_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string", description: "The message shown to the visitor." },
    handover: {
      description: "The kind of staff help needed, or null when none is.",
      anyOf: [{ type: "string", enum: ENQUIRY_CATEGORIES.map((c) => c.value) }, { type: "null" }],
    },
  },
  required: ["reply", "handover"],
  additionalProperties: false,
};

export interface AiOptions {
  anthropic?: Anthropic;
  model?: AssistantModel;
  onUsage?: (usage: AiUsage) => void;
}

/**
 * Asks Claude for the next reply. The instructions and knowledge base are cached (prompt caching)
 * since they change rarely. Contact details visitors type are masked before anything is sent.
 * Throws AssistantUnavailableError on any failure so callers can fall back.
 */
export async function generateAiReply(knowledge: string, history: ChatTurn[], options: AiOptions = {}): Promise<AiReply> {
  const { anthropic = getClient(), model = assistantModel(), onUsage } = options;
  const started = Date.now();
  try {
    const response = await anthropic.beta.messages.create(
      {
        model,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: REPLY_SCHEMA } },
        system: [
          { type: "text", text: ASSISTANT_INSTRUCTIONS },
          { type: "text", text: `<reference_material>\n${knowledge}\n</reference_material>`, cache_control: { type: "ephemeral" } },
        ],
        messages: history.map((t) => ({ role: t.role, content: t.role === "user" ? withoutPersonalDetails(t.content) : t.content })),
      },
      { signal: AbortSignal.timeout(TOTAL_WAIT_MS) },
    );

    const price = ASSISTANT_MODELS[model];
    const u = response.usage;
    const cacheWriteTokens = u.cache_creation_input_tokens ?? 0;
    const cacheReadTokens = u.cache_read_input_tokens ?? 0;
    onUsage?.({
      model,
      ms: Date.now() - started,
      inputTokens: u.input_tokens,
      outputTokens: u.output_tokens,
      cacheWriteTokens,
      cacheReadTokens,
      usd: (u.input_tokens * price.input + u.output_tokens * price.output + cacheWriteTokens * price.cacheWrite + cacheReadTokens * price.cacheRead) / 1e6,
    });

    // Only a finished answer is safe to parse: refusals and cut-off answers may not match the schema.
    if (response.stop_reason !== "end_turn") throw new AssistantUnavailableError(`Stopped: ${response.stop_reason}`);
    const raw = response.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text").at(-1)?.text ?? "";
    let parsed: { reply?: unknown; handover?: unknown };
    try {
      parsed = JSON.parse(raw) as typeof parsed;
    } catch {
      throw new AssistantUnavailableError("Unreadable response");
    }
    const text = typeof parsed?.reply === "string" ? parsed.reply.trim() : "";
    if (!text) throw new AssistantUnavailableError("Empty response");
    return { text, handover: ENQUIRY_CATEGORIES.find((c) => c.value === parsed.handover)?.value ?? null };
  } catch (err) {
    if (err instanceof AssistantUnavailableError) throw err;
    if (err instanceof Anthropic.AuthenticationError) throw new AssistantUnavailableError("Invalid API key");
    if (err instanceof Anthropic.RateLimitError) throw new AssistantUnavailableError("Provider rate limit");
    if (err instanceof Anthropic.APIError) throw new AssistantUnavailableError(`Provider error ${err.status ?? "(no connection or too slow)"}`);
    throw new AssistantUnavailableError(err instanceof Error ? err.name : "Unknown error");
  }
}
