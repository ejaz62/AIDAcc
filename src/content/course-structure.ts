/**
 * The confirmed modules of the AI Training Programme (see knowledge/aida/05-curriculum.md) and the placeholders
 * staff start from. Actual lesson titles and learning materials are supplied by AIDA; never write them here.
 */
export const PLACEHOLDER = "[Placeholder]";

export const COURSE_MODULES = [
  "Claude and AI tools",
  "Website development using AI",
  "AI agent development",
  "AI agent deployment",
  "AI agents and AI employees",
  "WhatsApp AI assistants and employees",
  "Practical AI automation",
  "Claude course preparation: Claude 101",
  "Claude course preparation: Claude Code 101",
  "Claude course preparation: Introduction to Claude Cowork",
] as const;

export const PLACEHOLDER_LESSON = `${PLACEHOLDER} Lesson 1`;

export const PLACEHOLDER_ITEMS = [
  { category: "NOTES", title: `${PLACEHOLDER} Notes` },
  { category: "DOWNLOAD", title: `${PLACEHOLDER} Download` },
  { category: "PROJECT_FILE", title: `${PLACEHOLDER} Project files` },
  { category: "TEMPLATE", title: `${PLACEHOLDER} Template` },
  { category: "EXERCISE", title: `${PLACEHOLDER} Exercise` },
] as const;

export const isPlaceholder = (title: string) => title.trim().toLowerCase().startsWith(PLACEHOLDER.toLowerCase());
