/**
 * Central site content.
 *
 * IMPORTANT: AIDA has not yet supplied verified programme, fee, contact or
 * institutional information. Everything below is neutral draft copy.
 * Items marked `placeholder: true` are visibly labelled as draft in the UI.
 * Replace them with approved information before launch — never add invented
 * courses, fees, dates, contact details, statistics or accreditation claims.
 */

export const site = {
  name: "AIDA",
  fullName: "Artificial Intelligence Digital Academy",
  description:
    "AIDA — the Artificial Intelligence Digital Academy. A one-month AI Training Programme for complete beginners, with live classes online or in Lahore.",
} as const;

export interface NavItem {
  label: string;
  href: string;
  /** Sub-pages shown in a dropdown (Courses). */
  children?: ReadonlyArray<{ label: string; href: string; description?: string }>;
}

/** Public course information lives under Courses; the Student Portal is separate (for enrolled students). */
export const navigation: ReadonlyArray<NavItem> = [
  { label: "Home", href: "/" },
  {
    label: "About",
    href: "/about",
    children: [
      { label: "About AIDA", href: "/about", description: "Who we are and how we teach" },
      { label: "Founder Profile", href: "/founder", description: "Meet Muhammad Ejaz, founder and instructor" },
    ],
  },
  {
    label: "Courses",
    href: "/programmes",
    children: [
      { label: "AI Training Programme", href: "/programme", description: "One-month live course for beginners" },
      { label: "Curriculum", href: "/curriculum", description: "What you will learn, module by module" },
      { label: "Admission", href: "/fees-admission", description: "How to enrol, requirements and refunds" },
      { label: "All courses", href: "/programmes", description: "Every course AIDA offers" },
    ],
  },
  { label: "Lead Finder", href: "/lead-finder" },
  { label: "Pay Directly", href: "/pay" },
  { label: "FAQs", href: "/faq" },
  { label: "Contact", href: "/contact" },
];

export const portalLink = { label: "Student Portal", href: "/portal" } as const;

export const footerNavigation = [
  { label: "Home", href: "/" },
  { label: "About AIDA", href: "/about" },
  { label: "Founder Profile", href: "/founder" },
  { label: "AI Training Programme", href: "/programme" },
  { label: "Curriculum", href: "/curriculum" },
  { label: "Pay directly", href: "/pay" },
  { label: "Admission", href: "/fees-admission" },
  { label: "Lead Finder", href: "/lead-finder" },
  { label: "All courses", href: "/programmes" },
  { label: "Student Portal", href: "/portal" },
  { label: "Register interest", href: "/register-interest" },
  { label: "FAQs", href: "/faq" },
  { label: "Contact", href: "/contact" },
  { label: "Privacy notice", href: "/privacy" },
] as const;

/** Staff sign-in, shown in the footer in the top menu's style, without its border or bold text. */
export const adminLink = { label: "Admin", href: "/admin/sign-in" } as const;

export const registerCta = { label: "Register interest", href: "/register-interest" } as const;
export const applyCta = { label: "Apply now", href: "/admission" } as const;

/** Shown wherever Register Interest appears, so it is never mistaken for an admission application. */
export const notAnApplication = {
  title: "Registering interest is not an application",
  body: "Registering interest only lets AIDA contact you with news. It is not an application for admission, does not reserve a place and creates no commitment for you or for AIDA. To apply for a place, please use the Student Admission Form at /admission.",
} as const;

export const hero = {
  eyebrow: "Artificial Intelligence Digital Academy",
  title: "Master practical AI in",
  highlight: "one month.",
  lead: "Join the AIDA AI Training Programme: one month of live, instructor-led classes for complete beginners, online or in Lahore — no coding needed. Learn Claude and AI tools, build websites with AI and create AI agents.",
  primaryCta: { label: "View the programme", href: "/programme" },
  secondaryCta: { label: "Pay directly", href: "/pay" },
  highlights: ["One-month live course", "Online on Zoom or in Lahore", "Ask AIDA assistant, any time"],
} as const;

export const about = {
  eyebrow: "About AIDA",
  title: "An academy built around artificial intelligence",
  lead: "Artificial intelligence is changing how we learn, work and create. AIDA exists to make AI education clear, practical and accessible.",
  placeholder: false,
} as const;

export const pillars = [
  {
    icon: "brain",
    title: "Understand AI",
    body: "Build a clear grasp of the core ideas behind modern artificial intelligence.",
  },
  {
    icon: "wrench",
    title: "Apply it in practice",
    body: "Learn through hands-on work that connects concepts to real tasks.",
  },
  {
    icon: "shield",
    title: "Use it responsibly",
    body: "Consider the ethical, social and safety questions that come with AI.",
  },
  {
    icon: "globe",
    title: "Learn digitally",
    body: "Lessons, notes and exercises on the website, with lifetime access.",
  },
] as const;

export const approach = {
  eyebrow: "How it works",
  title: "Your path with AIDA",
  lead: "How to join the AIDA AI Training Programme.",
  placeholder: false,
  steps: [
    { title: "Contact Reception", body: "Call or message AIDA Reception on +92 322 720 4898 with any questions." },
    { title: "Agree your batch", body: "Choose online or Lahore classes. Staff confirm the start date and, for Lahore, your group and class time." },
    { title: "Pay the fee", body: "AIDA staff send you the payment details directly once your batch is agreed." },
    { title: "Get confirmed", body: "AIDA verifies your payment and then confirms your registration." },
  ],
} as const;

export const programmes = {
  eyebrow: "Programmes",
  title: "Programme catalogue",
  lead: "Official AIDA programme information has not been published yet. Each programme listing will show the details below once confirmed.",
  /** Fields every programme listing will present. Values are deliberately unset. */
  fields: ["Overview", "Who it is for", "Duration", "Study format", "Entry requirements", "Fees"],
} as const;

export const contact = {
  eyebrow: "Ready to start?",
  title: "Join the next AIDA batch",
  lead: "Contact AIDA Reception to agree your batch, or register your interest and we will get in touch.",
} as const;

/** AIDA Reception's WhatsApp — the main way visitors start a conversation. */
export const whatsapp = {
  display: "+92 322 720 4898",
  number: "923227204898",
  greeting: "Assalam o Alaikum! I'd like to know about the AIDA AI Training Programme.",
} as const;

/** wa.me link that opens a chat with AIDA Reception, with an optional pre-written first message. */
export function whatsappHref(text: string = whatsapp.greeting): string {
  return `https://wa.me/${whatsapp.number}?text=${encodeURIComponent(text)}`;
}
