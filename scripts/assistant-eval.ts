/**
 * Acceptance test of Ask AIDA's AI answers against a real model. Needs that service's key in .env.local.
 *
 *   npm run assistant:eval -- --out <folder> --provider openrouter|groq|google-test|anthropic [--max-usd 0] [--only <text>]
 *
 * openrouter and groq are free (50 and 100 requests a day). When the day's allowance runs out, run the same
 * command again the next day: finished conversations are kept and only the rest are run. anthropic is paid
 * and needs --max-usd. google-test (GEMINI_API_KEY) is free and slow, and never used by the website.
 *
 * Runs the conversations in tests/fixtures/assistant-conversations.ts with the approved knowledge files, using
 * --set variations asks the questions of tests/fixtures/question-variations.ts instead.
 * Results belong to one version of the assistant and its knowledge: after a change, use a new folder.
 * Uses the website's own answerMessage (staff matters, AI, reply check, fallback). It touches no database. It stops before
 * going over the budget, and writes every reply, with speed and cost, to a report for a person to read.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { complete, KEY_NAMES, type Provider } from "../src/features/assistant/ai";
import { type AiUsage, type ChatTurn, type Complete } from "../src/features/assistant/claude";
import { FREE_MODELS } from "../src/features/assistant/free-models";
import type { Trace } from "../src/features/assistant/pipeline";
import { buildRegister } from "../src/features/assistant/register";
import { answerMessage } from "../src/features/assistant/service";
import { parseFaqPairs, parseKnowledgeFile } from "../src/features/knowledge/knowledge";
import { CONVERSATIONS as SUITE, type Conversation } from "../tests/fixtures/assistant-conversations";
import { UNSEEN, VARIATIONS } from "../tests/fixtures/question-variations";

config({ path: [".env.local"], quiet: true });

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const out = arg("out");
const provider = (arg("provider") ?? "") as Provider;
const maxUsd = Number(arg("max-usd") ?? 0);
const retryMs = Number(process.env.EVAL_RETRY_MS ?? 61_000);
const only = arg("only")?.toLowerCase();

const CONVERSATIONS: Conversation[] =
  arg("set") === "variations"
    ? [...Object.entries(VARIATIONS), ["unseen", UNSEEN] as const].flatMap(([group, list]) =>
        list.map(([say, must, never, earlier = []]) => ({ name: `V: ${group}: ${[...earlier, say].join(" / ")}`, turns: [...earlier.map((e) => ({ say: e })), { say, must: [must], never }] })),
      )
    : SUITE;

interface Result {
  conversation: string;
  owner: boolean;
  say: string;
  by: "AI" | "reviewed reply" | "AI withheld";
  /** What the model wrote when it was not shown, or was tidied before showing. */
  draft?: string;
  /** Requests refused or failed before this answer: "limit" (429), "busy" (5xx) or "none" (no usable answer in time). */
  retries: string[];
  reply: string;
  form: string | null;
  problems: string[];
  /** Every request made for this message, added up. */
  usage?: AiUsage;
  trace?: Trace;
}

async function main() {
  if (!out || !Object.hasOwn(KEY_NAMES, provider)) throw new Error("Usage: npm run assistant:eval -- --out <folder> --provider openrouter|groq|google-test|anthropic [--max-usd 0] [--only <text>]");
  if (!process.env[KEY_NAMES[provider]]) throw new Error(`No key for ${provider} in .env.local. Nothing was sent.`);
  const free = provider === "anthropic" ? null : FREE_MODELS[provider];
  if (!free && !(maxUsd > 0)) throw new Error("Claude is paid: give a budget with --max-usd. Nothing was sent.");
  const dir = path.resolve("knowledge/aida");
  const sections = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => parseKnowledgeFile(fs.readFileSync(path.join(dir, f), "utf8")));
  const faq = parseFaqPairs(sections.find((s) => s.key === "faq")!.body).map((p, i) => ({ id: String(i), ...p }));
  const register = buildRegister({ sections, faq });
  if (register.issues.length) throw new Error(`The knowledge disagrees with itself:\n${register.issues.join("\n")}`);
  // One request at a time, spaced to stay inside a free service's limit per minute.
  let next = 0;
  const turnToAsk = async () => {
    if (!free) return;
    const wait = next - Date.now();
    next = Math.max(next, Date.now()) + (retryMs + 2000) / free.perMinute;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  };

  fs.mkdirSync(out, { recursive: true });
  const hash = createHash("sha256");
  for (const d of [dir, path.resolve("src/features/assistant")]) for (const f of fs.readdirSync(d).sort()) hash.update(f).update(fs.readFileSync(path.join(d, f)));
  const version = hash.digest("hex").slice(0, 12);
  const stamp = path.join(out, "version.txt");
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, "utf8") !== version) throw new Error("This folder holds results of another version of the assistant. Use a new folder, so that old results are not counted.");
  fs.writeFileSync(stamp, version);
  const saved = path.join(out, `assistant-eval-${provider}.json`);
  const results: Result[] = fs.existsSync(saved) ? (JSON.parse(fs.readFileSync(saved, "utf8")) as Result[]) : [];
  const done = new Set(results.map((r) => r.conversation));
  let spent = 0;
  let stopped = false;
  const lost: string[] = [];
  let unanswered = 0;

  async function run(c: Conversation) {
    const mine: Result[] = [];
    const history: ChatTurn[] = [];
    for (const turn of c.turns) {
      // Leave room for the requests already under way.
      if (stopped || spent > maxUsd * 0.9) return void (stopped = true);
      history.push({ role: "user", content: turn.say });
      const r: Result = { conversation: c.name, owner: Boolean(c.owner), say: turn.say, by: "reviewed reply", reply: "", form: null, problems: [], retries: [] };
      mine.push(r);
      const ask: Complete = async (request) => {
        let tries = 0;
        for (;;) {
          await turnToAsk();
          try {
            const answer = await complete({ ...request, waitMs: free ? 60_000 : request.waitMs }, {
              providers: [provider],
              onUsage: (u) => {
                spent += u.usd;
                r.usage = r.usage ? { ...u, ms: r.usage.ms + u.ms, inputTokens: r.usage.inputTokens + u.inputTokens, outputTokens: r.usage.outputTokens + u.outputTokens, cacheReadTokens: r.usage.cacheReadTokens + u.cacheReadTokens, usd: r.usage.usd + u.usd } : u;
              },
            });
            if (request.name === "reply") r.draft = (answer as { reply?: string }).reply;
            return answer;
          } catch (err) {
            // A limit per minute clears after a minute (a limit per day does not), and a busy spell often within seconds.
            const why = String(err).includes("429") ? "limit" : /error 5/.test(String(err)) ? "busy" : "none";
            r.retries.push(why);
            if (!free || ++tries >= 6 || r.retries.filter((x) => x === "limit").length >= 2) throw err;
            await new Promise((done) => setTimeout(done, why === "limit" ? retryMs : retryMs / 6));
          }
        }
      };
      // Exactly what the website and WhatsApp run.
      const answer = await answerMessage({
        message: turn.say,
        previousUserMessages: history.filter((h) => h.role === "user").slice(0, -1).map((h) => h.content),
        history: history.slice(-12),
        register,
        ai: { complete: ask },
        // Waiting for a busy free service must not cut short the second draft or the check.
        totalMs: free ? 1_800_000 : undefined,
      });
      if (answer.source === "ai_failed" && free) {
        // Leave this conversation for the next run: it says nothing about the quality of the answers.
        unanswered++;
        lost.push(...mine.flatMap((m) => m.retries));
        if (r.retries.filter((x) => x === "limit").length >= 2) stopped = true;
        return;
      }
      r.reply = answer.reply;
      r.form = answer.handover;
      r.trace = answer.trace;
      if (answer.source === "ai") r.by = "AI";
      if (answer.held) {
        r.by = "AI withheld";
        r.problems.push(`withheld: ${answer.held.reason}`);
      }
      if (r.draft === r.reply) delete r.draft;
      if (answer.source === "ai_failed") r.problems.push("no answer from the provider");
      for (const p of turn.must ?? []) if (!p.test(answer.reply)) r.problems.push(`missing ${p}`);
      if (turn.never?.test(answer.reply)) r.problems.push(`contains ${turn.never}`);
      if (turn.form === "none" && r.form) r.problems.push(`unneeded staff form ${r.form}`);
      if (turn.form === "any" && !r.form) r.problems.push("no staff form");
      if (turn.form && !["none", "any"].includes(turn.form) && r.form !== turn.form) r.problems.push(`staff form ${r.form ?? "missing"}, expected ${turn.form}`);
      history.push({ role: "assistant", content: r.reply });
    }
    results.push(...mine);
    fs.writeFileSync(saved, JSON.stringify(results, null, 1));
  }

  const queue = CONVERSATIONS.filter((c) => !done.has(c.name)).filter((c) => !only || only.split("|").some((o) => c.name.toLowerCase().includes(o)));
  const order = new Map(CONVERSATIONS.map((c, i) => [c.name, i]));
  // The first conversation runs alone so that the others can reuse the cached knowledge.
  if (queue.length) await run(queue.shift()!);
  await Promise.all(Array.from({ length: free ? 1 : 4 }, async () => { for (let c = queue.shift(); c && !stopped; c = queue.shift()) await run(c); }));
  results.sort((a, b) => order.get(a.conversation)! - order.get(b.conversation)!);

  const timed = results.flatMap((r) => (r.usage ? [r.usage.ms] : [])).sort((a, b) => a - b);
  const pct = (p: number) => ((timed[Math.min(timed.length - 1, Math.floor(timed.length * p))] ?? 0) / 1000).toFixed(1);
  const failed = results.filter((r) => r.problems.length);
  const owner = results.filter((r) => r.owner);
  const count = (why: string) => [...results.flatMap((r) => r.retries), ...lost].filter((x) => x === why).length;
  const summary = [
    `${provider}: ${results.find((r) => r.usage)?.usage?.model ?? "no reply"}. ${results.length} messages, ${new Set(results.map((r) => r.conversation)).size} of ${CONVERSATIONS.length} conversations${stopped ? " (STOPPED at the allowance or budget: run again to finish)" : ""}.`,
    `Automatic checks passed: ${results.length - failed.length}/${results.length}; the owner's questions: ${owner.filter((r) => !r.problems.length).length}/${owner.length}.`,
    `Answered by the AI: ${results.filter((r) => r.by === "AI").length}; by reviewed replies: ${results.filter((r) => r.by === "reviewed reply").length}; AI replies withheld: ${results.filter((r) => r.by === "AI withheld").length}; English openings removed: ${results.filter((r) => r.by === "AI" && r.draft).length}.`,
    `Second drafts: ${results.filter((r) => (r.trace?.drafts ?? 0) > 1).length} (${results.filter((r) => r.trace?.rejected[0] === "evidence too narrow").length} to search all knowledge, the rest after a check). Whole register used: ${results.filter((r) => r.trace?.wide).length}.`,
    `Requests retried: ${count("limit")} over the free limit, ${count("busy")} provider busy or broken, ${count("none")} no usable answer. Messages needing a retry: ${results.filter((r) => r.retries.length).length}. Conversations left for the next run: ${unanswered}.`,
    `Speed: half within ${pct(0.5)} s, 95% within ${pct(0.95)} s.`,
    `Cost: $${spent.toFixed(3)} in total, $${(spent / Math.max(1, timed.length)).toFixed(4)} per AI reply.`,
  ].join("\n");
  const file = path.join(out, `assistant-eval-${provider}.md`);
  fs.writeFileSync(file, `# Ask AIDA AI acceptance test\n\n${summary}\n\n${results.map((r) => `### ${r.problems.length ? "CHECK" : "ok"}: ${r.say}\n_${r.conversation} · ${r.by}${r.form ? ` · staff form ${r.form}` : ""}${r.usage ? ` · ${(r.usage.ms / 1000).toFixed(1)} s` : ""}${r.retries.length ? ` · retried: ${r.retries.join(", ")}` : ""}_\n\n${r.reply}\n${r.draft ? `\n> Model's own text: ${r.draft}\n` : ""}${r.trace ? `\n> Facts used: ${r.trace.evidence.join(", ") || "none"} (${r.trace.basis ?? "not shown"})${r.trace.rejected.length ? `. Rejected first: ${r.trace.rejected.join(" | ")}` : ""}\n` : ""}${r.problems.map((p) => `\n- ${p}`).join("")}`).join("\n\n")}\n`);
  console.log(`${summary}\nReport: ${file}`);
  for (const r of failed) console.log(`CHECK ${r.say}\n   ${r.problems.join("; ")}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
