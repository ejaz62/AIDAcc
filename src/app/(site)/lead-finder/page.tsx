import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CheckCircle2, Clock, MapPinned, MessageCircle, Search, ShieldCheck, XCircle } from "lucide-react";
import { Container } from "@/components/ui/primitives";
import { getDb } from "@/lib/db";
import { isGoogleSignInConfigured } from "@/lib/student-auth";
import { getPortalStudent } from "@/features/portal/session";
import { GoogleSignInButton, SignOutButton } from "@/features/portal/portal-forms";
import { leadFinderConfig } from "@/features/leads/lead-finder";
import { LeadFinder } from "@/features/leads/lead-finder-form";
import { FREE_SEARCHES, LEAD_PACK } from "@/features/leads/credits";
import { getLeadBalance } from "@/features/leads/service";
import { BuySearchesButton } from "@/features/leads/buy-dialog";

export const metadata: Metadata = {
  title: "Lead Finder — find clients for your website or AI services",
  description:
    "Find local businesses on Google Maps that have no website, in about a minute. 2 free searches for AIDA students; PKR 500 for 5 searches.",
  alternates: { canonical: "/lead-finder" },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const EXAMPLE = [
  { name: "Example Beauty Salon", detail: "Beauty salon · 4.6 ★ (210 reviews)", status: "No website", tone: "bg-red-50 text-red-700 ring-red-200" },
  { name: "Example Dental Clinic", detail: "Dentist · 4.8 ★ (95 reviews)", status: "Social page only", tone: "bg-amber-50 text-amber-800 ring-amber-200" },
  { name: "Example Restaurant", detail: "Restaurant · 4.2 ★ (1,140 reviews)", status: "Has website", tone: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
];

const STEPS = [
  { icon: Search, title: "Search", body: "Type a kind of business and a city — for example “salon” in “Lahore, Pakistan”." },
  { icon: Clock, title: "Wait about a minute", body: "Up to 20 businesses from Google Maps, with those that have no website listed first." },
  { icon: MessageCircle, title: "Reach out", body: "Message each owner on WhatsApp with a polite, ready-made message you can edit." },
];

function Notice({ tone, children }: { tone: "error" | "success"; children: React.ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`mb-5 rounded-(--radius-control) border px-4 py-3 text-sm ${tone === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}
    >
      {children}
    </p>
  );
}

async function Tool({ searchParams }: { searchParams: SearchParams }) {
  const [user, sp] = await Promise.all([getPortalStudent(), searchParams]);
  const config = leadFinderConfig();

  if (!user) {
    return (
      <div className="rounded-(--radius-card) border border-border bg-surface p-6 sm:p-8">
        {sp.signin === "failed" && <Notice tone="error">Google sign-in didn&apos;t finish. Please try again.</Notice>}
        {sp.signin === "unavailable" && <Notice tone="error">Google sign-in isn&apos;t available right now. Please try again later.</Notice>}
        {sp.signedout === "1" && <Notice tone="success">You have signed out.</Notice>}
        <h2 className="text-xl font-bold text-ink-950">Sign in to start searching</h2>
        <p className="mt-2 text-ink-600">
          AIDA students: sign in with the Gmail you use for the Student Portal to get your {FREE_SEARCHES.student} free searches.
          Not a student yet? Sign in, then buy {LEAD_PACK.searches} searches for {LEAD_PACK.pricePkrLabel} — or{" "}
          <Link href="/programme" className="font-semibold text-cyan-300 hover:underline">
            join AIDA
          </Link>{" "}
          and get {FREE_SEARCHES.student} free.
        </p>
        <div className="mt-5">
          {isGoogleSignInConfigured() ? (
            <GoogleSignInButton returnTo="/lead-finder" />
          ) : (
            <p className="text-sm text-ink-600">Sign-in is being set up. Please check back soon.</p>
          )}
        </div>
        <p className="mt-4 flex items-start gap-2 text-sm text-ink-500">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          AIDA receives only your name, email address and profile picture from Google — never your password.
        </p>
      </div>
    );
  }

  const balance = await getLeadBalance(getDb(), user.id);
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-(--radius-card) border border-border bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-700">
          Signed in as <span className="font-semibold text-ink-950">{user.email}</span>
        </p>
        <SignOutButton returnTo="/lead-finder" />
      </div>
      <LeadFinder mode="user" senderName={user.name} email={user.email} connected={Boolean(config.token)} initialBalance={balance} />
    </div>
  );
}

export default function LeadFinderPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <section className="relative isolate overflow-hidden">
        <div aria-hidden className="bg-grid absolute inset-0 -z-10 opacity-40 [mask-image:radial-gradient(ellipse_at_top,black_20%,transparent_65%)]" />
        <div aria-hidden className="absolute -top-40 left-1/2 -z-10 h-[28rem] w-[60rem] -translate-x-1/2 rounded-full bg-cyan-500/15 blur-3xl" />
        <Container className="grid gap-10 pt-16 pb-14 sm:pt-20 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-cyan-300 uppercase">
              <MapPinned className="size-4" aria-hidden /> AIDA Lead Finder
            </p>
            <h1 className="mt-5 text-4xl leading-[1.08] font-extrabold tracking-tight text-ink-950 sm:text-5xl">
              Find your next clients <span className="text-cyan-300">in about a minute.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-600">
              Built for AIDA students who sell websites and WhatsApp AI assistants. Search any city, and see which local businesses
              still have no website — with their phone number and a ready-made WhatsApp message.
            </p>
            <ul className="mt-6 space-y-2 text-ink-700">
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-400" aria-hidden /> {FREE_SEARCHES.student} free searches for every AIDA
                student
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-400" aria-hidden /> Then {LEAD_PACK.pricePkrLabel} for{" "}
                {LEAD_PACK.searches} searches — pay as you go, no subscription. Not a student? Buy a pack to start.
              </li>
            </ul>
          </div>
          <div className="rounded-(--radius-card) border border-border bg-surface p-5 shadow-lg">
            <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Example result · “salon” in Lahore</p>
            <ul className="mt-3 divide-y divide-border">
              {EXAMPLE.map((e) => (
                <li key={e.name} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink-950">{e.name}</p>
                    <p className="text-sm text-ink-500">{e.detail}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${e.tone}`}>{e.status}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-500">Illustration only — real searches show real businesses from Google Maps.</p>
          </div>
        </Container>
      </section>

      <section className="border-y border-border/60 py-14">
        <Container>
          <h2 className="text-2xl font-bold text-ink-950 sm:text-3xl">How it works</h2>
          <ol className="mt-8 grid gap-4 md:grid-cols-3">
            {STEPS.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="rounded-(--radius-card) border border-border bg-surface p-5">
                <p className="flex items-center gap-2 text-xs font-bold tracking-widest text-cyan-300 uppercase">
                  <Icon className="size-4" aria-hidden /> Step {i + 1}
                </p>
                <p className="mt-2 font-bold text-ink-950">{title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-600">{body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section id="search" className="scroll-mt-20 py-14">
        <Container className="max-w-5xl">
          <Suspense fallback={<div className="h-48 animate-pulse rounded-(--radius-card) bg-ink-200/40" />}>
            <Tool searchParams={searchParams} />
          </Suspense>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            <div className="rounded-(--radius-card) border border-border bg-surface p-5">
              <p className="font-bold text-ink-950">Need more searches?</p>
              <p className="mt-1.5 text-sm text-ink-600">
                {LEAD_PACK.pricePkrLabel} for {LEAD_PACK.searches} searches. Pay by Easypaisa or bank transfer, send the screenshot on WhatsApp with the Gmail you
                signed in with, and AIDA adds the searches to your account.
              </p>
              <BuySearchesButton className="mt-3 inline-block text-sm">See payment details →</BuySearchesButton>
            </div>
            <div className="rounded-(--radius-card) border border-border bg-surface p-5">
              <p className="flex items-center gap-2 font-bold text-ink-950">
                <XCircle className="size-5 text-amber-400" aria-hidden /> Use it responsibly
              </p>
              <p className="mt-1.5 text-sm text-ink-600">
                Contact businesses one at a time with a personal message, and stop if they say no. Bulk messages to strangers are spam
                and can get your WhatsApp number banned.
              </p>
            </div>
          </div>
        </Container>
      </section>
    </>
  );
}
