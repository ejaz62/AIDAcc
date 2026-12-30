import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PROGRAMME_FACTS } from "@/content/programme-facts";
import { OUTDATED_FACTS } from "@/features/knowledge/publish-policies";

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "generated" ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)]));

describe("approved policies (December 2026)", () => {
  it("no page, knowledge file or message states a fact from the earlier 10-day format", () => {
    const files = [...walk("src"), ...walk("knowledge")].filter((f) => /\.(tsx?|md)$/.test(f) && !f.endsWith("publish-policies.ts"));
    expect(files.length).toBeGreaterThan(100);
    const bad = files.flatMap((f) => fs.readFileSync(f, "utf8").split("\n").flatMap((line, i) => (OUTDATED_FACTS.test(line) && !line.includes("Earlier format:") && !line.startsWith("retired:") ? [`${f}:${i + 1} ${line.trim().slice(0, 100)}`] : [])));
    expect(bad).toEqual([]);
  });

  it("the course bank and Easypaisa details are not published with the course fee", () => {
    const text = walk("knowledge").filter((f) => !f.includes("lead-finder")).map((f) => fs.readFileSync(f, "utf8")).join("\n");
    expect(text).not.toMatch(/IBAN|PK84|02110103919602|Easypaisa/i);
    for (const f of ["src/content/landing-pages.ts", "src/content/site.ts"]) expect(fs.readFileSync(f, "utf8")).not.toMatch(/Easypaisa|IBAN/i);
  });

  it("the catalogue entry states the confirmed facts and fits its database columns", () => {
    expect(PROGRAMME_FACTS.fees).toContain("PKR 20,000, USD 75 or SAR 300");
    expect(PROGRAMME_FACTS.summary.length).toBeLessThanOrEqual(300);
    expect(PROGRAMME_FACTS.duration.length).toBeLessThanOrEqual(200);
    expect(PROGRAMME_FACTS.studyFormat.length).toBeLessThanOrEqual(200);
  });
});
