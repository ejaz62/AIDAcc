import type { Metadata } from "next";
import { CalendarDays, CheckCircle2, MapPin, MessageCircle, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ClassSchedule } from "@/components/shared/class-schedule";
import { Container } from "@/components/ui/primitives";
import { AdmissionForm } from "@/features/admission/admission-form";
import { COURSE_DEFAULT } from "@/features/admission/schema";
import { getPublishedProgrammes } from "@/features/content/queries";

export const metadata: Metadata = {
  title: "Student Admission Form",
  description: "Apply for the AIDA AI Training Programme: a one-month live course for beginners, online or in Lahore.",
};

const RECEPTION_WHATSAPP = "https://wa.me/923227204898";

const STEPS = [
  "Submit this form.",
  "AIDA Reception contacts you on WhatsApp to confirm your batch.",
  "Pay the course fee using the details AIDA staff send you.",
  "AIDA verifies your payment and confirms your place.",
];

export default async function AdmissionPage() {
  const programmes = await getPublishedProgrammes();
  const courses = programmes.length ? programmes.map((p) => p.title) : [COURSE_DEFAULT];

  return (
    <>
      <PageHeader
        eyebrow="Official enrolment"
        title="Student Admission Form"
        lead="Begin your one-month, hands-on journey in AI agents, website development with AI and WhatsApp AI employees. Suitable for complete beginners."
      />
      <Container className="grid gap-8 py-14 sm:py-20 lg:grid-cols-[1fr_22rem]">
        <div className="rounded-(--radius-card) border border-border bg-surface p-6 sm:p-10">
          <h2 className="text-xl font-bold text-ink-950">Your application</h2>
          <p className="mt-1 text-sm text-ink-500">Questions marked * are required.</p>
          <div className="mt-8">
            <AdmissionForm courses={courses} whatsappHref={RECEPTION_WHATSAPP} />
          </div>
        </div>

        <aside className="space-y-6">
          <div className="rounded-(--radius-card) border border-border bg-surface p-6">
            <h2 className="font-bold text-ink-950">How admission works</h2>
            <ol className="mt-4 space-y-3">
              {STEPS.map((s, i) => (
                <li key={s} className="flex gap-3 text-sm text-ink-700">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-on-brand">
                    {i + 1}
                  </span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-(--radius-card) border border-border bg-surface p-6">
            <h2 className="font-bold text-ink-950">At a glance</h2>
            <ul className="mt-4 space-y-3 text-sm text-ink-700">
              <li className="flex gap-3"><CalendarDays className="size-4 shrink-0 text-cyan-400" aria-hidden /> One month · online and Lahore classes have different days</li>
              <li className="flex gap-3"><MapPin className="size-4 shrink-0 text-cyan-400" aria-hidden /> Live on Zoom, or in a classroom in Lahore</li>
              <li className="flex gap-3"><Wallet className="size-4 shrink-0 text-cyan-400" aria-hidden /> PKR 20,000 · USD 75 · SAR 300</li>
              <li className="flex gap-3"><CheckCircle2 className="size-4 shrink-0 text-cyan-400" aria-hidden /> Laptop compulsory · no coding needed</li>
            </ul>
          </div>
          <div className="space-y-3">
            <h2 className="font-bold text-ink-950">Class schedule</h2>
            <ClassSchedule compact />
          </div>
          <a
            href={RECEPTION_WHATSAPP}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-(--radius-card) bg-emerald-500 px-5 py-4 font-semibold text-slate-950 hover:bg-emerald-400"
          >
            <MessageCircle className="size-5" aria-hidden /> Questions? WhatsApp Reception
          </a>
        </aside>
      </Container>
    </>
  );
}
