import fs from "node:fs";
import path from "node:path";
import { buildRegister } from "@/features/assistant/register";
import { parseFaqPairs, parseKnowledgeFile } from "@/features/knowledge/knowledge";

/** The approved knowledge files, as the website and WhatsApp use them. */
export const sections = fs.readdirSync(path.resolve("knowledge/aida")).filter((f) => f.endsWith(".md")).sort().map((f) => parseKnowledgeFile(fs.readFileSync(path.resolve("knowledge/aida", f), "utf8")));
export const faq = parseFaqPairs(sections.find((s) => s.key === "faq")!.body).map((p, i) => ({ id: String(i), ...p }));
export const register = buildRegister({ sections, faq });
