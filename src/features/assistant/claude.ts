import Anthropic from "@anthropic-ai/sdk";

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

/** One request to an AI service, the same for every service. The service adds nothing of its own. */
export interface ModelRequest {
  /** What it is for: "reply" or "check". */
  name: string;
  /** The same for every visitor, so it can be cached. */
  instructions: string;
  /** What belongs to this message: evidence and notes. */
  context: string;
  /** Personal details must already be masked (privacy.ts). */
  messages: ChatTurn[];
  /** JSON schema of the answer. */
  schema: object;
  waitMs: number;
}
/** Sends a request and returns the parsed answer, or throws AssistantUnavailableError. */
export type Complete = (request: ModelRequest) => Promise<unknown>;

export interface AiUsage {
  model: string;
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

/** Reads the model's answer, whichever service produced it. */
export function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new AssistantUnavailableError("Unreadable response");
  }
}

export interface AiOptions {
  anthropic?: Anthropic;
  model?: AssistantModel;
  onUsage?: (usage: AiUsage) => void;
}

/** Asks Claude. Throws AssistantUnavailableError on any failure so callers can fall back. */
export async function askClaude(request: ModelRequest, options: AiOptions = {}): Promise<unknown> {
  const { anthropic = getClient(), model = assistantModel(), onUsage } = options;
  const started = Date.now();
  try {
    const response = await anthropic.beta.messages.create(
      {
        model,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: request.schema as Record<string, unknown> } },
        system: [
          { type: "text", text: request.instructions, cache_control: { type: "ephemeral" } },
          ...(request.context ? [{ type: "text" as const, text: request.context }] : []),
        ],
        messages: request.messages,
      },
      { signal: AbortSignal.timeout(request.waitMs) },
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
    return parseJson(raw);
  } catch (err) {
    if (err instanceof AssistantUnavailableError) throw err;
    if (err instanceof Anthropic.AuthenticationError) throw new AssistantUnavailableError("Invalid API key");
    if (err instanceof Anthropic.RateLimitError) throw new AssistantUnavailableError("Provider rate limit");
    if (err instanceof Anthropic.APIError) throw new AssistantUnavailableError(`Provider error ${err.status ?? "(no connection or too slow)"}`);
    throw new AssistantUnavailableError(err instanceof Error ? err.name : "Unknown error");
  }
}
