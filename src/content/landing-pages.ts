/**
 * Search landing pages: one page per thing people type into Google
 * ("AI course in Lahore", "WhatsApp AI employee course", …).
 *
 * Every fact here comes from AIDA's published knowledge base (knowledge/aida/*.md):
 * 10 days, live online, monthly batches 1st–10th / 11th–20th / 21st–30th,
 * 9:00–10:00 PM PKT, fees PKR 15,000 / SAR 200 / USD 55, laptop + Claude Pro needed,
 * certificate on completion, students keep their source code. Never add claims
 * (numbers of students, job placement, earnings, teaching language) that AIDA has not confirmed.
 */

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
  lead: string;
  /** Fee shown first for this audience. */
  fee: { label: string; amount: string };
  /** Class time in the reader's own time zone, when it differs from Pakistan. */
  localTime?: string;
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

const FEE_PK = { label: "Course fee (Pakistan)", amount: "PKR 15,000" };
const FEE_SA = { label: "Course fee (Saudi Arabia)", amount: "SAR 200" };
const FEE_INTL = { label: "Course fee (international)", amount: "USD 55" };

const common = {
  noCoding: {
    q: "Do I need coding experience?",
    a: "No. The programme is designed for complete beginners. No coding, programming or technical background is needed.",
  },
  laptop: {
    q: "What do I need to join?",
    a: "A laptop (a mobile phone alone is not enough), an internet connection and a Claude Pro subscription, which is required for the training workflow. The free version of ChatGPT is enough.",
  },
  missed: {
    q: "What if I miss a class?",
    a: "Class recordings are provided for revision and catching up. Students are expected to attend at least 8 of the 10 days.",
  },
  certificate: {
    q: "Do I get a certificate?",
    a: "Yes. You receive an AIDA certificate when you successfully complete the course, and you keep your project files and source code.",
  },
} satisfies Record<string, LandingFaq>;

export const landingPages: LandingPage[] = [
  {
    slug: "ai-course-pakistan",
    metaTitle: "Online AI Course in Pakistan for Beginners — 10 Days, Live | AIDA",
    metaDescription:
      "Learn AI in 10 days with live online classes from anywhere in Pakistan. Claude, AI websites, AI agents and WhatsApp AI employees. No coding needed. Fee PKR 15,000.",
    eyebrow: "AI course in Pakistan",
    title: "Learn AI in 10 days,",
    accent: "from anywhere in Pakistan.",
    lead: "AIDA's AI Training Programme is a live, instructor-led online course for complete beginners. In 10 evening classes you learn to use Claude and AI tools, build websites with AI, and create AI agents and WhatsApp AI employees.",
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
      { q: "When are the classes?", a: "Every day of the course from 9:00 PM to 10:00 PM Pakistan time. New batches start every month: 1st–10th, 11th–20th and 21st–30th." },
      { q: "How do I pay?", a: "In Pakistan, by Easypaisa to 0322 7204898 (account holder Muhammad Ejaz). Your place is confirmed once AIDA has verified the payment." },
      common.laptop,
    ],
    whatsappMessage: "Assalam o Alaikum! I'm in Pakistan and want to join the AIDA AI course. Which batch is next?",
  },
  {
    slug: "ai-course-lahore",
    metaTitle: "AI Course in Lahore — Live Online Classes for Beginners | AIDA",
    metaDescription:
      "A Lahore-based AI academy teaching live online classes: Claude, AI website development, AI agents and WhatsApp AI employees. 10 days, 9–10 PM, no coding needed.",
    eyebrow: "AI course · Lahore",
    title: "An AI course from Lahore,",
    accent: "learned from your own home.",
    lead: "AIDA is founded and taught by Muhammad Ejaz, based in Lahore. Classes are live and online, so you learn from home in the evening — no travel and no traffic — with a real instructor teaching you step by step.",
    fee: FEE_PK,
    whoFor: [
      "Students in Lahore who want practical AI skills alongside their studies",
      "Professionals who can only learn in the evening",
      "Shop and business owners who want a website or a WhatsApp AI assistant",
      "Anyone who prefers learning from home over commuting to a class",
    ],
    focus: [
      { title: "Taught by the founder", body: "Muhammad Ejaz teaches the classes himself and has completed all 10 Anthropic Claude Academy certifications." },
      { title: "Evening classes", body: "9:00–10:00 PM Pakistan time, so you can join after work or college." },
      { title: "Real projects", body: "Build websites, AI agents and WhatsApp AI employees — and keep your source code." },
    ],
    faq: [
      { q: "Is there a physical classroom in Lahore?", a: "No. AIDA's classes are live and online, so you join from home on your laptop." },
      common.noCoding,
      { q: "When are the classes?", a: "9:00 PM to 10:00 PM Pakistan time. New batches start every month: 1st–10th, 11th–20th and 21st–30th." },
      common.missed,
    ],
    whatsappMessage: "Assalam o Alaikum! I'm in Lahore and want to know about the AIDA AI course.",
  },
  {
    slug: "ai-course-saudi-arabia",
    metaTitle: "Online AI Course for Pakistanis in Saudi Arabia — SAR 200 | AIDA",
    metaDescription:
      "Live online AI classes for Pakistanis in Saudi Arabia, 7–8 PM Saudi time. Learn Claude, AI websites, AI agents and WhatsApp AI employees in 10 days. Fee SAR 200.",
    eyebrow: "AI course · Saudi Arabia",
    title: "Learn AI after work,",
    accent: "from Saudi Arabia.",
    lead: "Join AIDA's live online AI Training Programme from Riyadh, Jeddah, Dammam or anywhere in the Kingdom. Classes run in the evening Saudi time, so you can learn after your working day.",
    fee: FEE_SA,
    localTime: "7:00–8:00 PM Saudi time (9:00–10:00 PM Pakistan time)",
    whoFor: [
      "Pakistanis working in Saudi Arabia who want new skills for their career",
      "People planning their own business or freelance work",
      "Beginners with no coding background",
      "Anyone who can only study in the evening",
    ],
    focus: [
      { title: "Evening classes in your time zone", body: "7:00–8:00 PM in Saudi Arabia — after most working days end." },
      { title: "Skills you can sell", body: "Build websites with AI and set up AI agents and WhatsApp AI employees for businesses." },
      { title: "Recordings for busy weeks", body: "Class recordings help you revise and catch up." },
    ],
    faq: [
      { q: "How do I pay from Saudi Arabia?", a: "The fee for Saudi Arabia is SAR 200. Message AIDA Reception on WhatsApp for payment instructions. Your place is confirmed once AIDA has verified the payment." },
      { q: "What time are the classes in Saudi Arabia?", a: "7:00 PM to 8:00 PM Saudi time, which is 9:00 PM to 10:00 PM in Pakistan." },
      common.noCoding,
      common.laptop,
    ],
    whatsappMessage: "Assalam o Alaikum! I'm in Saudi Arabia and want to join the AIDA AI course. How do I pay the SAR 200 fee?",
  },
  {
    slug: "ai-course-for-overseas-pakistanis",
    metaTitle: "Online AI Course for Overseas Pakistanis — Live Classes | AIDA",
    metaDescription:
      "Live online AI course for overseas Pakistanis in the UAE, UK, Europe and beyond. 10 days, beginner-friendly, no coding. Learn Claude, AI websites and AI agents. USD 55.",
    eyebrow: "Overseas Pakistanis",
    title: "Wherever you live,",
    accent: "learn AI with AIDA.",
    lead: "AIDA's AI Training Programme is taught live online, so overseas Pakistanis can join from the UAE, the UK, Europe or anywhere else. Learn practical AI with a Pakistani instructor, at a fee that fits.",
    fee: FEE_INTL,
    localTime: "UAE 8:00–9:00 PM · UK 4:00–5:00 PM (winter) · Pakistan 9:00–10:00 PM",
    whoFor: [
      "Overseas Pakistanis who want practical AI skills for work",
      "People building a side business or freelance income online",
      "Beginners — no coding or technical background needed",
      "Anyone who wants to build and publish their own website with AI",
    ],
    focus: [
      { title: "Live, not just videos", body: "A real instructor teaches every class live, with recordings for revision." },
      { title: "Websites & AI agents", body: "Build websites with AI, AI agents and WhatsApp AI employees." },
      { title: "Keep your work", body: "You keep your project files and source code, and earn an AIDA certificate on completion." },
    ],
    faq: [
      { q: "How much is the fee outside Pakistan?", a: "USD 55 internationally, and SAR 200 in Saudi Arabia. Message AIDA Reception on WhatsApp for payment instructions from your country." },
      { q: "What time are the classes for me?", a: "Classes are 9:00–10:00 PM Pakistan time: 8:00–9:00 PM in the UAE and 4:00–5:00 PM in the UK in winter (5:00–6:00 PM in summer)." },
      common.missed,
      common.certificate,
    ],
    whatsappMessage: "Assalam o Alaikum! I live outside Pakistan and want to join the AIDA AI course. How do I pay?",
  },
  {
    slug: "whatsapp-ai-employee-course",
    metaTitle: "Learn to Build WhatsApp AI Employees — Beginner Course | AIDA",
    metaDescription:
      "Learn to build WhatsApp AI assistants and AI employees that answer customers 24/7. 10-day live online course for beginners, no coding needed. From PKR 15,000.",
    eyebrow: "WhatsApp AI employees",
    title: "Build a WhatsApp AI employee",
    accent: "that answers customers 24/7.",
    lead: "Businesses lose customers when nobody replies at night. In AIDA's 10-day course you learn how AI agents and WhatsApp AI assistants work, and how to build ones that answer common questions and pass difficult requests to a human.",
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
      "Learn to build and publish professional websites using AI tools like Claude — no coding experience needed. 10-day live online course in the evening. From PKR 15,000.",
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
      "Learn Claude AI for real work: websites, AI agents and automation. Taught live online by an instructor who completed all 10 Anthropic Claude Academy certifications.",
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
      { q: "Do I need a paid Claude subscription?", a: "Yes. A Claude Pro subscription is required for the training workflow. The free version of ChatGPT is enough." },
      common.noCoding,
      { q: "Who teaches the course?", a: "AIDA's founder, Muhammad Ejaz, teaches the classes himself. He has completed all 10 Anthropic Claude Academy certifications." },
      common.certificate,
    ],
    whatsappMessage: "Assalam o Alaikum! I want to learn Claude AI. Tell me about the AIDA course.",
  },
];

export function getLandingPage(slug: string): LandingPage | undefined {
  return landingPages.find((p) => p.slug === slug);
}
