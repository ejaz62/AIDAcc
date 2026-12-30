import { describe, expect, it } from "vitest";
import { answerMessage } from "@/features/assistant/service";
import { register } from "./fixtures/knowledge";
import { UNSEEN, VARIATIONS, type Variation } from "./fixtures/question-variations";

/** The built-in answers (no AI) on many wordings of the same questions, in English, Urdu and Roman Urdu. */
const check = async ([message, must, never, earlier = []]: Variation) => {
  const { reply } = await answerMessage({ message, previousUserMessages: earlier, history: [{ role: "user", content: message }], register, ai: null });
  expect(reply).toMatch(must);
  if (never) expect(reply).not.toMatch(never);
};
for (const [group, list] of Object.entries(VARIATIONS)) describe(group, () => void it.each(list.map((v) => [v[0], v] as const))("%s", (_, v) => check(v)));
describe("second set", () => void it.each(UNSEEN.map((v) => [v[0], v] as const))("%s", (_, v) => check(v)));
