import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpenCheck, CalendarClock, ClipboardCheck, CreditCard, GraduationCap, HelpCircle, ListChecks, RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Container } from "@/components/ui/primitives";
import { KnowledgeHelp, KnowledgeSections, PageBanner } from "@/features/knowledge/knowledge-content";

export const metadata: Metadata = {
  title: "AI Training Programme",
  description: "AIDA AI Training Programme: a one-month, live, instructor-led course for beginners, online or in Lahore.",
};

/** Everything about the programme in one place; each card links to the verified details. */
const GUIDE = [
  { icon: ListChecks, title: "Curriculum & learning outcomes", body: "What you will learn and build, module by module.", href: "/curriculum" },
  { icon: CalendarClock, title: "Schedule & attendance", body: "How long it lasts, class days and what to do if you miss one.", href: "#schedule" },
  { icon: CreditCard, title: "Fees & payment", body: "Course fees and how to pay.", href: "/pay" },
  { icon: ClipboardCheck, title: "Enrolment", body: "How to apply and confirm your place.", href: "/fees-admission#admission" },
  { icon: RotateCcw, title: "Refund policy", body: "When the course fee can be refunded.", href: "/fees-admission#refund" },
  { icon: HelpCircle, title: "Frequently asked questions", body: "Quick answers to common questions.", href: "/faq" },
] as const;

function ProgrammeGuide() {
  return (
    <section className="pt-16 sm:pt-20">
      <Container className="max-w-4xl">
        <h2 className="text-2xl font-bold text-ink-950 sm:text-3xl">Programme guide</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {GUIDE.map(({ icon: Icon, title, body, href }) => (
            <li key={title}>
              <Link
                href={href}
                className="group flex h-full flex-col rounded-(--radius-card) border border-border bg-surface p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-md"
              >
                <Icon className="size-6 text-brand-600" aria-hidden />
                <span className="mt-3 font-bold text-ink-950 group-hover:text-brand-700">{title}</span>
                <span className="mt-1 text-sm text-ink-600">{body}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-col gap-4 rounded-(--radius-card) border border-brand-200 bg-brand-50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex gap-3">
            <GraduationCap className="mt-0.5 size-6 shrink-0 text-brand-700" aria-hidden />
            <div>
              <p className="font-bold text-ink-950">Already enrolled?</p>
              <p className="text-sm text-ink-700">Open your lessons and course materials in the Student Portal.</p>
            </div>
          </div>
          <Link
            href="/portal"
            className="inline-flex items-center justify-center gap-2 rounded-(--radius-control) bg-brand-600 px-5 py-2.5 text-sm font-semibold text-on-brand hover:bg-brand-700"
          >
            <BookOpenCheck className="size-4" aria-hidden /> Student Portal <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>
      </Container>
    </section>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader eyebrow="AI Training Programme" title="AIDA AI Training Programme" lead="A one-month, live, instructor-led programme for complete beginners, online or in Lahore — no coding experience needed." />
      <PageBanner src="/images/learning-workspace.webp" alt="Students learning to build with AI on their laptops (illustrative)" />
      <ProgrammeGuide />
      <KnowledgeSections keys={["programme", "benefits", "schedule", "support", "certificates"]} />
      <KnowledgeHelp />
    </>
  );
}
