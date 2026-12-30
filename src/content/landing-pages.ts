/**
 * Search landing pages: one page per thing people type into Google
 * ("AI course in Lahore", "WhatsApp AI employee course", …).
 *
 * Every fact here comes from AIDA's published knowledge base (knowledge/aida/*.md):
 * one month, online on Zoom or in Lahore with the class days in class-schedule.ts, complete fee
 * PKR 20,000 / USD 75 / SAR 300 including the three Claude preparation courses, laptop compulsory,
 * Claude Pro never compulsory, lifetime access to materials. Not decided yet, so never state them:
 * Lahore class times, batch dates, maximum batch size, classroom address, payment instructions.
 * Never add claims (numbers of students, job placement, earnings, Anthropic partnership) that AIDA has not confirmed.
 */

import { LAHORE_CLASSES, ONLINE_CLASSES } from "./class-schedule";

export interface LandingFaq {
  q: string;
  a: string;
}

export interface LandingPage {
  slug: string;
  /** Browser tab / Google result title. */
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  title: string;
  /** Words of the title shown in the accent colour. */
  accent: string;
  /** For visitors outside Pakistan, who can only join on Zoom: shows the online schedule alone. */
  onlineOnly?: boolean;
  lead: string;
  /** Fee shown first for this audience. */
  fee: { label: string; amount: string };
  whoFor: string[];
  /** Learning areas to emphasise first (all are part of the one programme). */
  focus: { title: string; body: string }[];
  faq: LandingFaq[];
  /** Pre-written WhatsApp message, so Reception knows which page the visitor came from. */
  whatsappMessage: string;
}

export const CURRICULUM = [
  "Claude and AI tools",
  "Website development using AI",
  "AI agent development",
  "AI agent deployment",
  "AI agents and AI employees",
  "WhatsApp AI assistants and employees",
  "Practical AI automation",
] as const;

const FEE_PK = { label: "Complete fee (Pakistan)", amount: "PKR 20,000" };
const FEE_SA = { label: "Complete fee (Saudi Arabia)", amount: "SAR 300" };
const FEE_INTL = { label: "Complete fee (international)", amount: "USD 75" };

const common = {
  noCoding: {
    q: "Do I need coding experience?",
    a: "No. The programme is designed for complete beginners. No coding, programming or technical background is needed.",
  },
  laptop: {
    q: "What do I need to join?",
    a: "A laptop (a mobile phone alone is not enough) and an internet connection. Claude Pro is never compulsory; if you want a paid subscription, you arrange it yourself.",
  },
  missed: {
    q: "What if I miss a class?",
    a: "You can catch up in your Student Portal with the lessons, notes and exercises. Live attendance is strongly encouraged, but missing classes alone does not cost you the certificate.",
  },
  certificate: {
    q: "Do I get a certificate?",
    a: "Yes. You receive an AIDA Certificate of Completion when you complete the required learning activities and the final practical project and demonstrate the practical skills taught. You also keep your project files and source code.",
  },
  schedule: {
    q: "When are the classes?",
    a: `${ONLINE_CLASSES} ${LAHORE_CLASSES} Ask AIDA Reception for the next batch date.`,
  },
  onlineSchedule: {
    q: "When are the online classes?",
    a: `${ONLINE_CLASSES} Ask AIDA Reception for the next batch date.`,
  },
  payment: {
    q: "How do I pay?",
    a: "AIDA staff send you the payment details directly once your batch is agreed. Your place is confirmed once AIDA has verified the payment.",
  },
} satisfies Record<string, LandingFaq>;

export const landingPages: LandingPage[] = [
  {
    slug: "ai-course-pakistan",
    metaTitle: "AI Course in Pakistan for Beginners — One Month, Live | AIDA",
    metaDescription:
      "Learn AI in one month with live classes from anywhere in Pakistan. Claude, AI websites, AI agents and WhatsApp AI employees. No coding needed. Fee PKR 20,000.",
    eyebrow: "AI course in Pakistan",
    title: "Learn AI in one month,",
    accent: "from anywhere in Pakistan.",
    lead: "AIDA's AI Training Programme is a live, instructor-led course for complete beginners, online on Zoom or in Lahore. In one month you learn to use Claude and AI tools, build websites with AI, and create AI agents and WhatsApp AI employees.",
    fee: FEE_PK,
    whoFor: [
      "Students and graduates who want practical AI skills",
      "Working professionals who want to use AI in their job",
      "Business owners who want a website or a WhatsApp AI assistant",
      "Freelancers who want to offer AI services to clients",
    ],
    focus: [
      { title: "Claude and AI tools", body: "Use modern AI assistants confidently for real work, step by step." },
      { title: "Websites with AI", body: "Build a business website with AI and publish it online." },
      { title: "AI agents & WhatsApp AI employees", body: "Create AI agents and WhatsApp assistants that answer customers 24/7." },
    ],
    faq: [
      common.noCoding,
      common.schedule,
      common.payment,
      common.laptop,
    ],
    whatsappMessage: "Assalam o Alaikum! I'm in Pakistan and want to join the AIDA AI course. Which batch is next?",
  },
  {
    slug: "ai-course-lahore",
    metaTitle: "AI Course in Lahore — Classroom or Online, for Beginners | AIDA",
    metaDescription:
      "A Lahore AI academy with physical and live online classes: Claude, AI websites, AI agents and WhatsApp AI employees. One month, no coding needed.",
    eyebrow: "AI course · Lahore",
    title: "An AI course in Lahore,",
    accent: "in the classroom or from home.",
    lead: "AIDA is founded and taught by Muhammad Ejaz, based in Lahore. You can attend physical classes in Lahore or join live on Zoom from home, with a real instructor teaching you step by step.",
    fee: FEE_PK,
    whoFor: [
      "Students in Lahore who want practical AI skills alongside their studies",
      "Working professionals who want to use AI in their job",
      "Shop and business owners who want a website or a WhatsApp AI assistant",
      "Anyone who prefers a classroom, or wants to learn from home",
    ],
    focus: [
      { title: "Taught by the founder", body: "Muhammad Ejaz teaches the classes himself and has completed all 10 Anthropic Claude Academy certifications." },
      { title: "Classroom or Zoom", body: "Choose physical classes in Lahore, in Group A or Group B, or live online classes in the evening." },
      { title: "Real projects", body: "Build websites, AI agents and WhatsApp AI employees — and keep your source code." },
    ],
    faq: [
      { q: "Is there a physical classroom in Lahore?", a: "Yes. You can attend physical classes in Lahore or join online on Zoom. AIDA Reception will confirm the classroom address and any separate classroom charges." },
      common.noCoding,
      common.schedule,
      common.missed,
    ],
    whatsappMessage: "Assalam o Alaikum! I'm in Lahore and want to know about the AIDA AI course.",
  },
  {
    slug: "ai-course-saudi-arabia",
    metaTitle: "Online AI Course for Pakistanis in Saudi Arabia — SAR 300 | AIDA",
    metaDescription:
      "Live online AI classes for Pakistanis in Saudi Arabia. Learn Claude, AI websites, AI agents and WhatsApp AI employees in one month. Fee SAR 300.",
    eyebrow: "AI course · Saudi Arabia",
    title: "Learn practical AI,",
    accent: "from Saudi Arabia.",
    onlineOnly: true,
    lead: "Join AIDA's live online AI Training Programme from Riyadh, Jeddah, Dammam or anywhere in the Kingdom. Classes are on Zoom for one month: Monday to Friday in the first week, then Monday to Wednesday.",
    fee: FEE_SA,
    whoFor: [
      "Pakistanis working in Saudi Arabia who want new skills for their career",
      "People planning their own business or freelance work",
      "Beginners with no coding background",
      "Anyone who wants live teaching without travelling to a classroom",
    ],
    focus: [
      { title: "Live on Zoom", body: "Join from anywhere in the Kingdom, 9:00 pm to 10:00 pm Pakistan time, extended when required." },
      { title: "Skills you can sell", body: "Build websites with AI and set up AI agents and WhatsApp AI employees for businesses." },
      { title: "Lifetime access", body: "Lessons, notes, templates and exercises stay in your Student Portal for revision and catching up." },
    ],
    faq: [
      { q: "How do I pay from Saudi Arabia?", a: "The complete fee is SAR 300. AIDA staff send you the payment details directly once your batch is agreed. Your place is confirmed once AIDA has verified the payment." },
      common.onlineSchedule,
      common.noCoding,
      common.laptop,
    ],
    whatsappMessage: "Assalam o Alaikum! I'm in Saudi Arabia and want to join the AIDA AI course. How do I pay the SAR 300 fee?",
  },
  {
    slug: "ai-course-for-overseas-pakistanis",
    metaTitle: "Online AI Course for Overseas Pakistanis — Live Classes | AIDA",
    metaDescription:
      "Live online AI course for overseas Pakistanis in the UAE, UK, Europe and beyond. One month, beginner-friendly, no coding. Learn Claude, AI websites and AI agents. USD 75.",
    eyebrow: "Overseas Pakistanis",
    title: "Wherever you live,",
    accent: "learn AI with AIDA.",
    onlineOnly: true,
    lead: "AIDA's AI Training Programme is taught live online, so overseas Pakistanis can join from the UAE, the UK, Europe or anywhere else. Learn practical AI with a Pakistani instructor, in English with explanations in Urdu.",
    fee: FEE_INTL,
    whoFor: [
      "Overseas Pakistanis who want practical AI skills for work",
      "People building a side business or freelance income online",
      "Beginners — no coding or technical background needed",
      "Anyone who wants to build and publish their own website with AI",
    ],
    focus: [
      { title: "Live, not just videos", body: "A real instructor teaches every class live, with lifetime access to the learning materials." },
      { title: "Websites & AI agents", body: "Build websites with AI, AI agents and WhatsApp AI employees." },
      { title: "Keep your work", body: "You keep your project files and source code, and can earn an AIDA Certificate of Completion." },
    ],
    faq: [
      { q: "How much is the fee outside Pakistan?", a: "The complete fee is USD 75, or SAR 300 in Saudi Arabia. AIDA staff send you the payment details directly once your batch is agreed." },
      common.onlineSchedule,
      common.missed,
      common.certificate,
    ],
    whatsappMessage: "Assalam o Alaikum! I live outside Pakistan and want to join the AIDA AI course. How do I pay?",
  },
  {
    slug: "whatsapp-ai-employee-course",
    metaTitle: "Learn to Build WhatsApp AI Employees — Beginner Course | AIDA",
    metaDescription:
      "Learn to build WhatsApp AI assistants and AI employees that answer customers 24/7. One-month live course for beginners, no coding needed. Fee PKR 20,000.",
    eyebrow: "WhatsApp AI employees",
    title: "Build a WhatsApp AI employee",
    accent: "that answers customers 24/7.",
    lead: "Businesses lose customers when nobody replies at night. In AIDA's one-month course you learn how AI agents and WhatsApp AI assistants work, and how to build ones that answer common questions and pass difficult requests to a human.",
    fee: FEE_PK,
    whoFor: [
      "Business owners who get many WhatsApp enquiries",
      "Freelancers who want to offer AI employees to clients",
      "Marketing and customer-service staff",
      "Beginners curious about AI agents — no coding needed",
    ],
    focus: [
      { title: "WhatsApp AI assistants", body: "Assistants that answer FAQs and share business information around the clock." },
      { title: "AI agents & AI employees", body: "How agents work, and how to give them knowledge, rules and a human hand-over." },
      { title: "Deployment", body: "Take an AI agent from your laptop to something real people can use." },
    ],
    faq: [
      common.noCoding,
      { q: "Is the course only about WhatsApp?", a: "No. It is one programme that also covers Claude and AI tools, website development with AI, AI agents and practical automation." },
      common.laptop,
      common.certificate,
    ],
    whatsappMessage: "Assalam o Alaikum! I want to learn to build WhatsApp AI employees. Tell me about the AIDA course.",
  },
  {
    slug: "ai-website-development-course",
    metaTitle: "Build Websites with AI — No-Coding Course for Beginners | AIDA",
    metaDescription:
      "Learn to build and publish professional websites using AI tools like Claude — no coding experience needed. One-month live course. Fee PKR 20,000.",
    eyebrow: "Website development with AI",
    title: "Build real websites with AI,",
    accent: "without learning to code first.",
    lead: "AI tools can now write much of the code. AIDA teaches you how to guide them: plan a website, build it with AI, fix problems and publish it online for a business or for yourself.",
    fee: FEE_PK,
    whoFor: [
      "Freelancers who want to build websites for clients",
      "Business owners who want their own website",
      "Students who want a practical, portfolio-ready skill",
      "Complete beginners — no coding background needed",
    ],
    focus: [
      { title: "Build with AI", body: "Use Claude and other AI tools to create modern, mobile-friendly websites." },
      { title: "Publish online", body: "Learn how to put your website live on the internet." },
      { title: "Keep your code", body: "You keep your project files and source code as a portfolio." },
    ],
    faq: [
      common.noCoding,
      { q: "Will I publish a real website?", a: "Yes. The course teaches how to publish websites online, and you keep your project files and source code." },
      common.laptop,
      common.missed,
    ],
    whatsappMessage: "Assalam o Alaikum! I want to learn website development with AI. Tell me about the AIDA course.",
  },
  {
    slug: "learn-claude-ai",
    metaTitle: "Learn Claude AI — Live Beginner Course in Pakistan | AIDA",
    metaDescription:
      "Learn Claude AI for real work: websites, AI agents and automation. Taught live by an instructor who completed all 10 Anthropic Claude Academy certifications.",
    eyebrow: "Learn Claude",
    title: "Learn Claude properly,",
    accent: "and use it for real work.",
    lead: "Claude is one of the most capable AI assistants available. AIDA's course starts with Claude and AI tools, then uses them to build websites, AI agents and automations — taught live by an instructor who completed all 10 Anthropic Claude Academy certifications.",
    fee: FEE_PK,
    whoFor: [
      "Anyone who has tried AI chatbots and wants to go further",
      "Professionals who want to work faster with AI",
      "Freelancers and business owners",
      "Complete beginners — no coding needed",
    ],
    focus: [
      { title: "Claude and AI tools", body: "Get dependable results from Claude, step by step." },
      { title: "Build with Claude", body: "Use Claude to create websites and AI agents." },
      { title: "Automate work", body: "Practical AI automation for everyday tasks." },
    ],
    faq: [
      { q: "Do I need a paid Claude subscription?", a: "No. Claude Pro is never compulsory. If you choose or need a paid subscription, you arrange and pay for it yourself." },
      common.noCoding,
      { q: "Is AIDA an official Anthropic partner?", a: "No. AIDA is an independent academy. It helps you prepare for Claude 101, Claude Code 101 and Introduction to Claude Cowork, and students must meet Anthropic's own eligibility requirements themselves." },
      { q: "Who teaches the course?", a: "AIDA's founder, Muhammad Ejaz, teaches the classes himself. He has completed all 10 Anthropic Claude Academy certifications." },
      common.certificate,
    ],
    whatsappMessage: "Assalam o Alaikum! I want to learn Claude AI. Tell me about the AIDA course.",
  },
];

export function getLandingPage(slug: string): LandingPage | undefined {
  return landingPages.find((p) => p.slug === slug);
}
