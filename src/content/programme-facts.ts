export const PROGRAMME_SLUG = "ai-training-programme";

/** The catalogue entry for AIDA's one programme, as shown at /programmes. Approved by the owner in December 2026. */
export const PROGRAMME_FACTS = {
  title: "AIDA AI Training Programme",
  summary:
    "A one-month, live, instructor-led programme for complete beginners, online or in Lahore: learn Claude and AI tools, AI website development, AI agents and automation, and how to publish websites online.",
  overview:
    "AIDA's comprehensive programme teaches practical AI skills through hands-on learning. Modules: Claude and AI tools; website development using AI; AI agent development and deployment; AI agents and AI employees; WhatsApp AI assistants and employees; practical AI automation. It also includes preparation for Claude 101, Claude Code 101 and Introduction to Claude Cowork. Students keep their project files and source code and have lifetime access to the learning materials. Taught in English with explanations in Urdu. AIDA is an independent academy.",
  audience: "Complete beginners. No coding, programming or technical background is required.",
  duration: "One month",
  studyFormat: "Online on Zoom: Monday to Friday in week one, then Monday to Wednesday, 9:00 to 10:00 pm Pakistan time. Lahore: Group A Monday to Wednesday, or Group B Thursday to Saturday. One-to-one on request.",
  entryRequirements: "A laptop is compulsory. Claude Pro is never compulsory. Students under 18 need the consent of a parent or guardian.",
  fees: "PKR 20,000, USD 75 or SAR 300 for the complete programme, including all three Claude preparation courses. Full refund only before the first class.",
} as const;

/** Answers to published questions that are not part of the FAQ knowledge file. */
export const OTHER_FAQ_ANSWERS = [
  {
    question: "What is AIDA?",
    answer:
      "AIDA (Artificial Intelligence Digital Academy) teaches practical AI skills through beginner-friendly, hands-on learning. It offers one comprehensive programme, the AIDA AI Training Programme: one month of live classes, online on Zoom or in Lahore. See /about and /programme.",
  },
] as const;
