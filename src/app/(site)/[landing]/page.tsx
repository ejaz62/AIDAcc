import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CalendarClock, CalendarDays, CheckCircle2, Laptop, MonitorPlay, Wallet } from "lucide-react";
import { ClassSchedule } from "@/components/shared/class-schedule";
import { Container } from "@/components/ui/primitives";
import { ButtonLink } from "@/components/ui/button";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { CURRICULUM, getLandingPage, landingPages } from "@/content/landing-pages";
import { whatsapp } from "@/content/site";
import { getSiteUrl } from "@/lib/site-config";


/** Only the pages listed in landing-pages.ts exist; any other address shows the 404 page. */
export function generateStaticParams() {
  return landingPages.map((p) => ({ landing: p.slug }));
}

type Props = { params: Promise<{ landing: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = getLandingPage((await params).landing);
  if (!page) return {};
  return {
    title: { absolute: page.metaTitle },
    description: page.metaDescription,
    alternates: { canonical: `/${page.slug}` },
    openGraph: { title: page.metaTitle, description: page.metaDescription, url: `/${page.slug}`, type: "website" },
  };
}

const STEPS = [
  { title: "Message us on WhatsApp", body: "Ask anything and agree your batch — or fill in the online admission form." },
  { title: "Pay the course fee", body: "Staff send you the payment details directly once your batch is agreed." },
  { title: "Get confirmed", body: "Once AIDA verifies your payment, your place is confirmed and your Student Portal code is emailed to you." },
  { title: "Start learning", body: "Join the live classes online or in Lahore and build real projects." },
];

export default async function LandingPageView({ params }: Props) {
  const page = getLandingPage((await params).landing);
  if (!page) notFound();

  const base = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Course",
        name: "AIDA AI Training Programme",
        description: page.metaDescription,
        url: new URL(`/${page.slug}`, base).toString(),
        provider: { "@type": "EducationalOrganization", name: "AIDA — Artificial Intelligence Digital Academy", url: base.toString() },
        offers: [
          { "@type": "Offer", category: "Paid", price: "20000", priceCurrency: "PKR" },
          { "@type": "Offer", category: "Paid", price: "300", priceCurrency: "SAR" },
          { "@type": "Offer", category: "Paid", price: "75", priceCurrency: "USD" },
        ],
        hasCourseInstance: ["Online", "Onsite"].map((courseMode) => ({
          "@type": "CourseInstance",
          courseMode,
          courseSchedule: { "@type": "Schedule", repeatFrequency: "Monthly", repeatCount: 1 },
          instructor: { "@type": "Person", name: "Muhammad Ejaz" },
        })),
      },
      {
        "@type": "FAQPage",
        mainEntity: page.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };

  const facts = [
    { icon: CalendarClock, label: "Duration", value: "One month" },
    { icon: CalendarDays, label: "Classes", value: page.onlineOnly ? "Monday to Wednesday, after a Monday to Friday first week" : "Different days online and in Lahore, shown below" },
    { icon: MonitorPlay, label: "Format", value: page.onlineOnly ? "Live on Zoom" : "Live on Zoom, or in Lahore" },
    { icon: Wallet, label: page.fee.label, value: page.fee.amount },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <div aria-hidden className="bg-grid absolute inset-0 -z-10 opacity-40 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_65%)]" />
        <div aria-hidden className="absolute -top-40 left-1/2 -z-10 h-[28rem] w-[60rem] -translate-x-1/2 rounded-full bg-cyan-500/15 blur-3xl" />
        <Container className="pt-16 pb-14 sm:pt-20 sm:pb-20">
          <p className="text-xs font-bold tracking-[0.2em] text-cyan-300 uppercase">{page.eyebrow}</p>
          <h1 className="mt-5 max-w-4xl text-4xl leading-[1.08] font-extrabold tracking-tight text-ink-950 sm:text-6xl">
            {page.title} <span className="text-cyan-300">{page.accent}</span>
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-600">{page.lead}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <WhatsAppButton size="lg" message={page.whatsappMessage}>
              Chat with us on WhatsApp
            </WhatsAppButton>
            <ButtonLink href="/admission" variant="secondary" size="lg">
              Apply online <ArrowRight className="size-4" aria-hidden />
            </ButtonLink>
          </div>
          <p className="mt-3 text-sm text-ink-500">AIDA Reception on WhatsApp: {whatsapp.display}</p>

          <dl className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {facts.map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-(--radius-card) border border-border bg-surface/60 p-4">
                <dt className="flex items-center gap-2 text-xs font-semibold tracking-wide text-ink-500 uppercase">
                  <Icon className="size-4 text-cyan-300" aria-hidden /> {label}
                </dt>
                <dd className="mt-1.5 font-semibold text-ink-950">{value}</dd>
              </div>
            ))}
          </dl>
          <h2 className="mt-10 text-xl font-bold text-ink-950">Class schedule</h2>
          <ClassSchedule onlineOnly={page.onlineOnly} className="mt-4" />
        </Container>
      </section>

      {/* Focus */}
      <section className="border-t border-border/60 py-16 sm:py-20">
        <Container>
          <h2 className="text-2xl font-bold text-ink-950 sm:text-3xl">What you will be able to do</h2>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {page.focus.map((f) => (
              <li key={f.title} className="rounded-(--radius-card) border border-border bg-surface p-6">
                <p className="font-bold text-ink-950">{f.title}</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-600">{f.body}</p>
              </li>
            ))}
          </ul>
        </Container>
      </section>

      {/* Who it is for + full curriculum */}
      <section className="py-16 sm:py-20">
        <Container className="grid gap-10 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold text-ink-950 sm:text-3xl">This course is for you if…</h2>
            <ul className="mt-6 space-y-3">
              {page.whoFor.map((w) => (
                <li key={w} className="flex gap-3 text-ink-700">
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-400" aria-hidden /> {w}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex gap-3 rounded-(--radius-card) border border-border bg-surface p-5">
              <Laptop className="mt-0.5 size-5 shrink-0 text-cyan-300" aria-hidden />
              <p className="text-sm leading-relaxed text-ink-700">
                <span className="font-semibold text-ink-950">You will need:</span> a laptop (a phone alone is not enough) and an internet
                connection. Claude Pro is not compulsory, and no coding experience is needed.
              </p>
            </div>
          </div>
          <div className="rounded-(--radius-card) border border-border bg-surface p-6 sm:p-8">
            <h2 className="text-xl font-bold text-ink-950">Everything the programme covers</h2>
            <ol className="mt-5 space-y-3">
              {CURRICULUM.map((c, i) => (
                <li key={c} className="flex items-center gap-3 text-ink-700">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-cyan-400/10 text-xs font-bold text-cyan-300">
                    {i + 1}
                  </span>
                  {c}
                </li>
              ))}
            </ol>
            <p className="mt-5 text-sm text-ink-500">
              Plus publishing websites online. You keep your project files and source code, have lifetime access to the
              learning materials, and prepare for three Claude courses.{" "}
              <Link href="/curriculum" className="font-semibold text-cyan-300 hover:underline">
                Full curriculum
              </Link>
            </p>
          </div>
        </Container>
      </section>

      {/* How to join */}
      <section className="border-y border-border/60 py-16 sm:py-20">
        <Container>
          <h2 className="text-2xl font-bold text-ink-950 sm:text-3xl">How to join</h2>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-(--radius-card) border border-border bg-surface p-5">
                <p className="text-xs font-bold tracking-widest text-cyan-300 uppercase">Step {i + 1}</p>
                <p className="mt-2 font-bold text-ink-950">{s.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{s.body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* FAQ */}
      <section className="py-16 sm:py-20">
        <Container className="max-w-3xl">
          <h2 className="text-2xl font-bold text-ink-950 sm:text-3xl">Common questions</h2>
          <div className="mt-6 divide-y divide-border rounded-(--radius-card) border border-border bg-surface">
            {page.faq.map((f) => (
              <details key={f.q} className="group p-5">
                <summary className="cursor-pointer list-none font-semibold text-ink-950 marker:hidden">
                  <span className="flex items-center justify-between gap-4">
                    {f.q}
                    <span className="text-cyan-300 transition-transform group-open:rotate-45" aria-hidden>+</span>
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-ink-600">{f.a}</p>
              </details>
            ))}
          </div>
          <p className="mt-4 text-sm text-ink-500">
            More answers on the <Link href="/faq" className="font-semibold text-cyan-300 hover:underline">FAQs page</Link> and{" "}
            <Link href="/pay" className="font-semibold text-cyan-300 hover:underline">Pay directly</Link> (fees and how to pay) and{" "}
            <Link href="/fees-admission" className="font-semibold text-cyan-300 hover:underline">Admission</Link>, including the refund policy.
          </p>
        </Container>
      </section>

      {/* Closing call to action */}
      <section className="pb-20">
        <Container>
          <div className="scale-original relative isolate overflow-hidden rounded-[1.75rem] border border-white/10 bg-ink-950 px-6 py-14 text-center sm:px-16">
            <div aria-hidden className="absolute -bottom-32 left-1/2 -z-10 h-72 w-[40rem] -translate-x-1/2 rounded-full bg-emerald-500/20 blur-3xl" />
            <h2 className="mx-auto max-w-2xl text-3xl font-bold text-white sm:text-4xl">Ready for the next batch?</h2>
            <p className="mx-auto mt-4 max-w-xl text-lg text-ink-300">
              Message AIDA Reception on WhatsApp. Ask your questions first — there is no obligation.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <WhatsAppButton size="lg" message={page.whatsappMessage}>
                Chat on WhatsApp
              </WhatsAppButton>
              <ButtonLink href="/programme" variant="outline-inverse" size="lg">
                See the full programme
              </ButtonLink>
            </div>
          </div>

          <nav aria-label="Related courses" className="mt-12">
            <p className="text-sm font-semibold text-ink-500">Also popular</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {landingPages
                .filter((p) => p.slug !== page.slug)
                .map((p) => (
                  <li key={p.slug}>
                    <Link href={`/${p.slug}`} className="inline-block rounded-full border border-border px-3 py-1.5 text-sm text-ink-700 hover:border-cyan-400/50 hover:text-ink-950">
                      {p.eyebrow}
                    </Link>
                  </li>
                ))}
            </ul>
          </nav>
        </Container>
      </section>
    </>
  );
}
