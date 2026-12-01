import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MapPinned } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Container } from "@/components/ui/primitives";
import { WhatsAppButton } from "@/components/shared/whatsapp-button";
import { KnowledgeHelp, KnowledgeSections } from "@/features/knowledge/knowledge-content";
import { LEAD_PACK } from "@/features/leads/credits";
import { whatsapp } from "@/content/site";
import { PaymentDetails } from "@/components/shared/payment-details";
import { BuySearchesButton } from "@/features/leads/buy-dialog";

export const metadata: Metadata = {
  title: "Pay directly",
  description: "AIDA course fees in PKR, SAR and USD, how to pay by Easypaisa, and how your payment is confirmed.",
  alternates: { canonical: "/pay" },
};

const STEPS = [
  {
    title: "Send the payment",
    body: "In Pakistan, pay by Easypaisa or bank transfer to Meezan Bank — the details are just below. From Saudi Arabia or another country, message AIDA Reception on WhatsApp for payment instructions.",
  },
  {
    title: "Send us the screenshot",
    body: `WhatsApp your payment screenshot to ${whatsapp.display} with your full name and the Gmail address you will use to sign in.`,
  },
  {
    title: "AIDA verifies it",
    body: "Your place is confirmed only after AIDA has checked the payment has arrived. A screenshot on its own is not proof of payment.",
  },
  {
    title: "Get your access",
    body: "Course: your activation code is emailed to your Gmail for the Student Portal. Lead Finder searches: they are added to your Lead Finder account.",
  },
];

export default function PayPage() {
  return (
    <>
      <PageHeader
        eyebrow="Pay directly"
        title="Pay your fee directly to AIDA"
        lead="No payment company in between: pay by Easypaisa or bank transfer, send us the screenshot, and AIDA confirms it personally."
      />

      <section className="pt-14 sm:pt-16">
        <Container className="max-w-4xl">
          <h2 className="text-2xl font-bold text-ink-950 sm:text-3xl">How to pay, in 4 steps</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-(--radius-card) border border-border bg-surface p-5">
                <p className="text-xs font-bold tracking-widest text-cyan-300 uppercase">Step {i + 1}</p>
                <p className="mt-2 font-bold text-ink-950">{s.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{s.body}</p>
              </li>
            ))}
          </ol>
          <h2 id="accounts" className="mt-10 scroll-mt-24 text-xl font-bold text-ink-950 sm:text-2xl">
            Pay to either account
          </h2>
          <div className="mt-4">
            <PaymentDetails />
          </div>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <WhatsAppButton size="lg" message="Assalam o Alaikum! I have paid the AIDA course fee. Here is my payment screenshot.">
              Send payment screenshot on WhatsApp
            </WhatsAppButton>
            <p className="text-sm text-ink-500">AIDA Reception: {whatsapp.display}</p>
          </div>
        </Container>
      </section>

      {/* The course fee table comes from the knowledge base (editable in Admin → Knowledge base). */}
      <KnowledgeSections keys={["fees"]} />

      <section id="lead-finder" className="scroll-mt-24 pb-6">
        <Container className="max-w-4xl">
          <div className="flex flex-col gap-4 rounded-(--radius-card) border border-cyan-400/30 bg-cyan-400/5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="flex gap-4">
              <MapPinned className="mt-1 size-7 shrink-0 text-cyan-300" aria-hidden />
              <div>
                <p className="text-lg font-bold text-ink-950">
                  Lead Finder searches: {LEAD_PACK.pricePkrLabel} for {LEAD_PACK.searches} searches
                </p>
                <p className="mt-1 text-sm text-ink-600">
                  Pay the same way, and tell us the Gmail address you sign in to the Lead Finder with. The searches are added to your account.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:items-end">
              <BuySearchesButton className="inline-flex h-11 items-center rounded-(--radius-control) bg-brand-600 px-5 text-sm text-on-brand hover:bg-brand-700 hover:no-underline">
                Buy searches
              </BuySearchesButton>
              <Link href="/lead-finder" className="inline-flex items-center gap-1 text-sm font-semibold text-cyan-300 hover:underline">
                What is the Lead Finder? <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          </div>
          <p className="mt-6 text-sm text-ink-500">
            Changed your mind? See the{" "}
            <Link href="/fees-admission#refund" className="font-semibold text-cyan-300 hover:underline">
              refund policy
            </Link>
            . Ready to enrol?{" "}
            <Link href="/admission" className="font-semibold text-cyan-300 hover:underline">
              Fill in the admission form
            </Link>
            .
          </p>
        </Container>
      </section>
      <KnowledgeHelp />
    </>
  );
}
