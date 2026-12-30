import { askClaude, AssistantUnavailableError, assistantModel, type AiUsage, type ModelRequest } from "./claude";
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

/** One slow service must leave time for the next. */
const FIRST_WAIT_MS = 12_000;

export interface AiOptions {
  providers?: Provider[];
  env?: Env;
  fetch?: typeof globalThis.fetch;
  onUsage?: (usage: AiUsage) => void;
}

/** Sends one request to the first chosen service that answers in time. */
export async function complete(request: ModelRequest, options: AiOptions = {}): Promise<unknown> {
  const { env = process.env, onUsage, fetch } = options;
  const providers = options.providers ?? aiProviders(env);
  const deadline = Date.now() + request.waitMs;
  const errors: string[] = [];
  for (const [i, p] of providers.entries()) {
    const left = deadline - Date.now();
    if (left < 1000) break;
    const timed = { ...request, waitMs: i < providers.length - 1 ? Math.min(left, FIRST_WAIT_MS) : left };
    try {
      if (p === "anthropic") return await askClaude(timed, { model: assistantModel(env), onUsage });
      return await askFreeModel(p, timed, { key: env[KEY_NAMES[p]] ?? "", onUsage, fetch });
    } catch (err) {
      if (!(err instanceof AssistantUnavailableError)) throw err;
      errors.push(`${p}: ${err.message}`);
    }
  }
  throw new AssistantUnavailableError(errors.join("; ") || "No AI service answered in time");
}
