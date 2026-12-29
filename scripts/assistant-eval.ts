/**
 * Acceptance test of Ask AIDA's AI answers against the real model. Needs ANTHROPIC_API_KEY and costs money.
 *
 *   npm run assistant:eval -- --out <folder> [--model claude-sonnet-5-6] [--max-usd 2] [--only <text>]
 *
 * Runs the conversations in tests/fixtures/assistant-conversations.ts with the approved knowledge files, using
 * the same steps as the website (staff matters, AI, reply check, fallback). It touches no database. It stops before
 * going over the budget, and writes every reply, with speed and cost, to a report for a person to read.
 */
import fs from "node:fs";
import path from "node:path";
import { config } from "dotenv";
import { assistantModel, generateAiReply, isAiConfigured, type AiReply, type AiUsage, type ChatTurn } from "../src/features/assistant/claude";
import { detectEscalation } from "../src/features/assistant/escalation";
import { findProblem } from "../src/features/assistant/guard";
import { buildKnowledge } from "../src/features/assistant/knowledge";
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
const maxUsd = Number(arg("max-usd") ?? 2);
const only = arg("only")?.toLowerCase();
const model = assistantModel({ ASSISTANT_MODEL: arg("model") });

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
  if (!out || !(maxUsd > 0)) throw new Error("Usage: npm run assistant:eval -- --out <folder> [--model …] [--max-usd 2] [--only <text>]");
  if (!isAiConfigured()) throw new Error("ANTHROPIC_API_KEY is not set (put it in .env.local). Nothing was sent.");
  const dir = path.resolve("knowledge/aida");
  const sections = fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => parseKnowledgeFile(fs.readFileSync(path.join(dir, f), "utf8")));
  const faq = parseFaqPairs(sections.find((s) => s.key === "faq")!.body).map((p, i) => ({ id: String(i), ...p }));
  const knowledge = buildKnowledge({ programmes: [], site: EMPTY_SITE_CONTENT, faq, sections });

  const results: Result[] = [];
  let spent = 0;
  let stopped = false;

  async function run(c: Conversation) {
    const history: ChatTurn[] = [];
    for (const turn of c.turns) {
      // Leave room for the requests already under way.
      if (spent > maxUsd * 0.9) return void (stopped = true);
      history.push({ role: "user", content: turn.say });
      const r: Result = { conversation: c.name, owner: Boolean(c.owner), say: turn.say, by: "AI", reply: "", form: null, problems: [] };
      results.push(r);
      const escalation = detectEscalation(turn.say);
      if (detectSituation(turn.say) === "crisis" || escalation) {
        Object.assign(r, { by: "reviewed reply", form: escalation, reply: "(the website's reviewed reply; tested separately)" });
      } else {
        let answer: AiReply | null = null;
        try {
          answer = await generateAiReply(knowledge, history.slice(-12), { model, onUsage: (u) => ((r.usage = u), (spent += u.usd)) });
        } catch (err) {
          r.by = "AI failed";
          r.problems.push(err instanceof Error ? err.message : String(err));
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
  }

  const queue = CONVERSATIONS.filter((c) => !only || c.name.toLowerCase().includes(only));
  const order = new Map(queue.map((c, i) => [c.name, i]));
  // The first conversation runs alone so that the others can reuse the cached knowledge.
  if (queue.length) await run(queue.shift()!);
  await Promise.all(Array.from({ length: 4 }, async () => { for (let c = queue.shift(); c && !stopped; c = queue.shift()) await run(c); }));
  results.sort((a, b) => order.get(a.conversation)! - order.get(b.conversation)!);

  const timed = results.flatMap((r) => (r.usage ? [r.usage.ms] : [])).sort((a, b) => a - b);
  const pct = (p: number) => ((timed[Math.min(timed.length - 1, Math.floor(timed.length * p))] ?? 0) / 1000).toFixed(1);
  const failed = results.filter((r) => r.problems.length);
  const owner = results.filter((r) => r.owner);
  const summary = [
    `Model: ${model}. ${results.length} messages${stopped ? " (STOPPED at the budget: incomplete)" : ""}.`,
    `Automatic checks passed: ${results.length - failed.length}/${results.length}; the owner's questions: ${owner.filter((r) => !r.problems.length).length}/${owner.length}.`,
    `Withheld by the reply check: ${results.filter((r) => r.by === "AI withheld").length}. Provider failures: ${results.filter((r) => r.by === "AI failed").length}.`,
    `Speed: half within ${pct(0.5)} s, 95% within ${pct(0.95)} s.`,
    `Cost: $${spent.toFixed(3)} in total, $${(spent / Math.max(1, timed.length)).toFixed(4)} per AI reply.`,
  ].join("\n");
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, `assistant-eval-${model}.md`);
  fs.writeFileSync(file, `# Ask AIDA AI acceptance test\n\n${summary}\n\n${results.map((r) => `### ${r.problems.length ? "CHECK" : "ok"}: ${r.say}\n_${r.conversation} · ${r.by}${r.form ? ` · staff form ${r.form}` : ""}${r.usage ? ` · ${(r.usage.ms / 1000).toFixed(1)} s` : ""}_\n\n${r.reply}\n${r.problems.map((p) => `\n- ${p}`).join("")}`).join("\n\n")}\n`);
  console.log(`${summary}\nReport: ${file}`);
  for (const r of failed) console.log(`CHECK ${r.say}\n   ${r.problems.join("; ")}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
