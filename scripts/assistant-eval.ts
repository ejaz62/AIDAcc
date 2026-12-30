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
 * the same steps as the website (staff matters, AI, reply check, fallback). It touches no database. It stops before
 * going over the budget, and writes every reply, with speed and cost, to a report for a person to read.
 */
import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { generateReply, KEY_NAMES, type Provider } from "../src/features/assistant/ai";
import { type AiReply, type AiUsage, type ChatTurn } from "../src/features/assistant/claude";
import { detectEscalation } from "../src/features/assistant/escalation";
import { findProblem } from "../src/features/assistant/guard";
import { FREE_MODELS } from "../src/features/assistant/free-models";
import { buildKnowledge, buildShortKnowledge } from "../src/features/assistant/knowledge";
import { detectSituation } from "../src/features/assistant/situations";
import { EMPTY_SITE_CONTENT } from "../src/features/content/site-content";
import { parseFaqPairs, parseKnowledgeFile } from "../src/features/knowledge/knowledge";
import { CONVERSATIONS, type Conversation } from "../tests/fixtures/assistant-conversations";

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

interface Result {
  conversation: string;
  owner: boolean;
  say: string;
  by: "AI" | "reviewed reply" | "AI withheld" | "AI failed";
  reply: string;
  form: string | null;
  problems: string[];
  usage?: AiUsage;
}

async function main() {
  if (!out || !Object.hasOwn(KEY_NAMES, provider)) throw new Error("Usage: npm run assistant:eval -- --out <folder> --provider openrouter|groq|google-test|anthropic [--max-usd 0] [--only <text>]");
  if (!process.env[KEY_NAMES[provider]]) throw new Error(`No key for ${provider} in .env.local. Nothing was sent.`);
  const free = provider === "anthropic" ? null : FREE_MODELS[provider];
  if (!free && !(maxUsd > 0)) throw new Error("Claude is paid: give a budget with --max-usd. Nothing was sent.");
  const dir = path.resolve("knowledge/aida");
  const sections = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => parseKnowledgeFile(fs.readFileSync(path.join(dir, f), "utf8")));
  const faq = parseFaqPairs(sections.find((s) => s.key === "faq")!.body).map((p, i) => ({ id: String(i), ...p }));
  const knowledge = buildKnowledge({ programmes: [], site: EMPTY_SITE_CONTENT, faq, sections });

  const both = { full: knowledge, short: buildShortKnowledge(sections) };
  // One request at a time, spaced to stay inside a free service's limit per minute.
  let next = 0;
  const turnToAsk = async () => {
    if (!free) return;
    const wait = next - Date.now();
    next = Math.max(next, Date.now()) + (retryMs + 2000) / free.perMinute;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  };

  fs.mkdirSync(out, { recursive: true });
  const saved = path.join(out, `assistant-eval-${provider}.json`);
  const results: Result[] = fs.existsSync(saved) ? (JSON.parse(fs.readFileSync(saved, "utf8")) as Result[]) : [];
  const done = new Set(results.map((r) => r.conversation));
  let spent = 0;
  let stopped = false;
  let busy = 0;
  let unanswered = 0;

  async function run(c: Conversation) {
    const mine: Result[] = [];
    const history: ChatTurn[] = [];
    for (const turn of c.turns) {
      // Leave room for the requests already under way.
      if (stopped || spent > maxUsd * 0.9) return void (stopped = true);
      history.push({ role: "user", content: turn.say });
      const r: Result = { conversation: c.name, owner: Boolean(c.owner), say: turn.say, by: "AI", reply: "", form: null, problems: [] };
      mine.push(r);
      const escalation = detectEscalation(turn.say);
      if (detectSituation(turn.say) === "crisis" || escalation) {
        Object.assign(r, { by: "reviewed reply", form: escalation, reply: "(the website's reviewed reply; tested separately)" });
      } else {
        let answer: AiReply | null = null;
        try {
          await turnToAsk();
          const ask = () => generateReply(both, history.slice(-12), { providers: [provider], waitMs: provider === "google-test" ? 90_000 : undefined, onUsage: (u) => ((r.usage = u), (spent += u.usd)) });
          // A free service's limit per minute clears after a minute (its limit per day does not), and a busy
          // spell (5xx or no answer) often within seconds.
          for (let tries = 1; !answer; tries++) {
            try {
              answer = await ask();
            } catch (err) {
              const limited = String(err).includes("429");
              if (!free || tries >= (limited ? 2 : 6)) throw err;
              busy++;
              await new Promise((done) => setTimeout(done, limited ? retryMs : retryMs / 6));
            }
          }
        } catch (err) {
          r.by = "AI failed";
          r.problems.push(err instanceof Error ? err.message : String(err));
          // Leave this conversation for the next run: it says nothing about the quality of the answers.
          if (free) {
            unanswered++;
            if (r.problems[0].includes("429")) stopped = true;
            return;
          }
        }
        if (answer) {
          r.reply = answer.text;
          r.form = answer.handover;
          const held = findProblem(answer.text, { knowledge, visitor: history.filter((h) => h.role === "user").map((h) => h.content) });
          if (held) {
            r.by = "AI withheld";
            r.problems.push(`withheld: ${held}`);
          }
          for (const p of turn.must ?? []) if (!p.test(answer.text)) r.problems.push(`missing ${p}`);
          if (turn.never?.test(answer.text)) r.problems.push(`contains ${turn.never}`);
        }
      }
      if (r.by !== "AI failed") {
        if (turn.form === "none" && r.form) r.problems.push(`unneeded staff form ${r.form}`);
        if (turn.form === "any" && !r.form) r.problems.push("no staff form");
        if (turn.form && !["none", "any"].includes(turn.form) && r.form !== turn.form) r.problems.push(`staff form ${r.form ?? "missing"}, expected ${turn.form}`);
      }
      history.push({ role: "assistant", content: r.reply || "(no reply)" });
    }
    results.push(...mine);
    fs.writeFileSync(saved, JSON.stringify(results, null, 1));
  }

  const queue = CONVERSATIONS.filter((c) => !done.has(c.name)).filter((c) => !only || c.name.toLowerCase().includes(only));
  const order = new Map(CONVERSATIONS.map((c, i) => [c.name, i]));
  // The first conversation runs alone so that the others can reuse the cached knowledge.
  if (queue.length) await run(queue.shift()!);
  await Promise.all(Array.from({ length: free ? 1 : 4 }, async () => { for (let c = queue.shift(); c && !stopped; c = queue.shift()) await run(c); }));
  results.sort((a, b) => order.get(a.conversation)! - order.get(b.conversation)!);

  const timed = results.flatMap((r) => (r.usage ? [r.usage.ms] : [])).sort((a, b) => a - b);
  const pct = (p: number) => ((timed[Math.min(timed.length - 1, Math.floor(timed.length * p))] ?? 0) / 1000).toFixed(1);
  const failed = results.filter((r) => r.problems.length);
  const owner = results.filter((r) => r.owner);
  const summary = [
    `${provider}: ${results.find((r) => r.usage)?.usage?.model ?? "no reply"}. ${results.length} messages, ${new Set(results.map((r) => r.conversation)).size} of ${CONVERSATIONS.length} conversations${stopped ? " (STOPPED at the allowance or budget: run again to finish)" : ""}.`,
    `Automatic checks passed: ${results.length - failed.length}/${results.length}; the owner's questions: ${owner.filter((r) => !r.problems.length).length}/${owner.length}.`,
    `Withheld by the reply check: ${results.filter((r) => r.by === "AI withheld").length}. Provider failures: ${results.filter((r) => r.by === "AI failed").length}.`,
    `This run: ${busy} refused or failed requests retried, ${unanswered} conversations left for the next run.`,
    `Speed: half within ${pct(0.5)} s, 95% within ${pct(0.95)} s.`,
    `Cost: $${spent.toFixed(3)} in total, $${(spent / Math.max(1, timed.length)).toFixed(4)} per AI reply.`,
  ].join("\n");
  const file = path.join(out, `assistant-eval-${provider}.md`);
  fs.writeFileSync(file, `# Ask AIDA AI acceptance test\n\n${summary}\n\n${results.map((r) => `### ${r.problems.length ? "CHECK" : "ok"}: ${r.say}\n_${r.conversation} · ${r.by}${r.form ? ` · staff form ${r.form}` : ""}${r.usage ? ` · ${(r.usage.ms / 1000).toFixed(1)} s` : ""}_\n\n${r.reply}\n${r.problems.map((p) => `\n- ${p}`).join("")}`).join("\n\n")}\n`);
  console.log(`${summary}\nReport: ${file}`);
  for (const r of failed) console.log(`CHECK ${r.say}\n   ${r.problems.join("; ")}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
