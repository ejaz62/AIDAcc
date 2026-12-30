import { AssistantUnavailableError, generateAiReply as askClaude, assistantModel, type AiReply, type AiUsage, type ChatTurn } from "./claude";
import type { Channel } from "./channel";
import { askFreeModel, FREE_MODELS, type FreeProvider } from "./free-models";

/*
 * Which AI service answers (ASSISTANT_PROVIDER). One name, or several in order of preference:
 * "openrouter,groq" tries OpenRouter first and Groq when OpenRouter fails or its free allowance is used up.
 */
type Env = Record<string, string | undefined>;
export type Provider = "anthropic" | FreeProvider;

export const KEY_NAMES: Record<Provider, string> = { anthropic: "ANTHROPIC_API_KEY", openrouter: "OPENROUTER_API_KEY", groq: "GROQ_API_KEY", "google-test": "GEMINI_API_KEY" };
/** Never offered to the website: Google may keep and read what its free service is sent. */
const TEST_ONLY: Provider = "google-test";
const LABELS: Record<Provider, string> = { anthropic: "Anthropic", openrouter: "OpenRouter (model host Decart)", groq: "Groq", [TEST_ONLY]: "Google (test only)" };

/** The chosen services that have a key, in order. Claude is paid, so it is used only when named. */
export function aiProviders(env: Env = process.env): Provider[] {
  const wanted = (env.ASSISTANT_PROVIDER ?? "").split(",").map((p) => p.trim().toLowerCase());
  return [...new Set(wanted)].filter((p): p is Provider => Object.hasOwn(KEY_NAMES, p) && p !== TEST_ONLY && Boolean(env[KEY_NAMES[p as Provider]]));
}

export type AiMode = "off" | "staff" | "on";
/**
 * Who gets AI answers (ASSISTANT_AI). Off unless switched on deliberately, so adding a key alone
 * changes nothing. "staff": only people signed in to the admin panel, to try it on the live site.
 */
export function aiMode(env: Env = process.env): AiMode {
  if (!aiProviders(env).length) return "off";
  return env.ASSISTANT_AI === "on" || env.ASSISTANT_AI === "staff" ? env.ASSISTANT_AI : "off";
}

const modelOf = (p: Provider, env: Env) => (p === "anthropic" ? assistantModel(env) : FREE_MODELS[p].model);
/** For the admin page: the services and models in use. */
export const describeAi = (env: Env = process.env) => aiProviders(env).map((p) => `${LABELS[p]}: ${modelOf(p, env)}`).join(", then ");
/** For the privacy notice: who receives the questions. */
export const aiCompanies = (env: Env = process.env) => aiProviders(env).map((p) => LABELS[p]).join(" or ");

export interface Knowledge {
  full: string;
  /** For services whose free allowance is too small for the whole knowledge base. */
  short: string;
}

/** The visitor waits at most this long in total before the approved answers take over. */
const TOTAL_WAIT_MS = 20_000;
/** One slow service must leave time for the next. */
const FIRST_WAIT_MS = 12_000;

export interface AiOptions {
  providers?: Provider[];
  env?: Env;
  /** Longest total wait. Only the acceptance test changes it. */
  waitMs?: number;
  fetch?: typeof globalThis.fetch;
  channel?: Channel;
  onUsage?: (usage: AiUsage) => void;
}

export async function generateReply(knowledge: Knowledge, history: ChatTurn[], options: AiOptions = {}): Promise<AiReply> {
  const { env = process.env, onUsage, fetch, channel } = options;
  const providers = options.providers ?? aiProviders(env);
  const deadline = Date.now() + (options.waitMs ?? TOTAL_WAIT_MS);
  const errors: string[] = [];
  for (const [i, p] of providers.entries()) {
    const left = deadline - Date.now();
    if (left < 1000) break;
    try {
      if (p === "anthropic") return await askClaude(knowledge.full, history, { model: assistantModel(env), onUsage, channel });
      const waitMs = i < providers.length - 1 ? Math.min(left, FIRST_WAIT_MS) : left;
      return await askFreeModel(p, FREE_MODELS[p].shortKnowledge ? knowledge.short : knowledge.full, history, { key: env[KEY_NAMES[p]] ?? "", waitMs, onUsage, fetch, channel });
    } catch (err) {
      if (!(err instanceof AssistantUnavailableError)) throw err;
      errors.push(`${p}: ${err.message}`);
    }
  }
  throw new AssistantUnavailableError(errors.join("; ") || "No AI service configured");
}
