import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, ArrowRight, BookOpen, CalendarDays, CheckCircle2, LifeBuoy, Lock, Megaphone, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Container } from "@/components/ui/primitives";
import { buttonClasses } from "@/components/ui/button";
import { getDb } from "@/lib/db";
import { isGoogleSignInConfigured } from "@/lib/student-auth";
import { listMyCourses } from "@/features/portal/access";
import { getPortalStudent } from "@/features/portal/session";
import { GoogleSignInButton, HelpForm, RedeemForm, SignOutButton } from "@/features/portal/portal-forms";

export const metadata: Metadata = {
  title: "Student Portal",
  description: "Enrolled AIDA students sign in with Google to open their courses, recordings and materials.",
  robots: { index: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

function Card({ title, icon: Icon, children }: { title: string; icon: typeof BookOpen; children: React.ReactNode }) {
  return (
    <section className="rounded-(--radius-card) border border-border bg-surface p-5 shadow-sm sm:p-7">
      <h2 className="mb-4 flex items-center gap-2.5 text-lg font-bold text-ink-950">
        <Icon className="size-5 text-brand-600" aria-hidden /> {title}
      </h2>
      {children}
    </section>
  );
}

function Notice({ tone, children }: { tone: "info" | "error" | "success"; children: React.ReactNode }) {
  const styles = {
    info: "border-brand-200 bg-brand-50 text-brand-900",
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  }[tone];
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`mb-6 rounded-(--radius-control) border px-4 py-3 text-sm ${styles}`}>
      {children}
    </p>
  );
}

function SignedOut({ notice }: { notice?: string }) {
  const ready = isGoogleSignInConfigured();
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="lg:col-span-3">
        {notice === "failed" && <Notice tone="error">Google sign-in didn&apos;t finish. Please try again.</Notice>}
        {notice === "unavailable" && <Notice tone="error">Google sign-in isn&apos;t available yet. Please try again later or contact AIDA.</Notice>}
        {notice === "signedout" && <Notice tone="success">You have signed out.</Notice>}
        <Card title="Sign in to your courses" icon={Lock}>
          <p className="text-ink-700">
            The Student Portal is for students who have paid and received an activation code from AIDA. Sign in with the{" "}
            <strong>same Gmail address</strong> AIDA sent your code to.
          </p>
          <div className="mt-6">
            {ready ? (
              <GoogleSignInButton />
            ) : (
              <p className="rounded-(--radius-control) border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                Google sign-in is being set up and will be available shortly. If you need your course now, please{" "}
                <Link href="/contact" className="font-semibold underline">
                  contact AIDA
                </Link>
                .
              </p>
            )}
          </div>
          <p className="mt-4 flex items-start gap-2 text-sm text-ink-500">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            Google confirms your email address. AIDA receives only your name, email address and profile picture — never your password.
          </p>
        </Card>
      </div>
      <div className="lg:col-span-2">
        <Card title="How it works" icon={BookOpen}>
          <ol className="space-y-3 text-sm text-ink-700">
            {[
              "AIDA verifies your payment and sends you an activation code for your Gmail address.",
              "Sign in here with Google, using that Gmail address.",
              "Enter your activation code once. Your course appears under My courses.",
              "Next time, just sign in with Google — no code needed.",
            ].map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-on-brand">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-5 text-sm text-ink-600">
            Not enrolled yet? See the <Link href="/programme" className="font-semibold text-brand-700 underline">AI Training Programme</Link> and{" "}
            <Link href="/fees-admission" className="font-semibold text-brand-700 underline">Fees &amp; Admission</Link>.
          </p>
        </Card>
      </div>
    </div>
  );
}

async function SignedIn({ student }: { student: NonNullable<Awaited<ReturnType<typeof getPortalStudent>>> }) {
  const courses = await listMyCourses(getDb(), student.id);
  const active = courses.filter((c) => c.status === "ACTIVE");
  const revoked = courses.filter((c) => c.status === "REVOKED");

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 rounded-(--radius-card) border border-border bg-surface p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4">
          {student.image ? (
            <Image src={student.image} alt="" width={48} height={48} unoptimized className="size-12 rounded-full" referrerPolicy="no-referrer" />
          ) : (
            <span className="flex size-12 items-center justify-center rounded-full bg-brand-600 text-lg font-bold text-on-brand" aria-hidden>
              {student.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-lg font-bold text-ink-950">Welcome, {student.name}</p>
            <p className="truncate text-sm text-ink-500">Signed in as {student.email}</p>
          </div>
        </div>
        <SignOutButton />
      </section>

      <Card title="My courses" icon={BookOpen}>
        {active.length === 0 ? (
          <p className="text-ink-600">
            No courses yet. If AIDA has sent you an activation code, enter it below to unlock your course.
          </p>
        ) : (
          <ul className="space-y-4">
            {active.map((c) => (
              <li key={c.id} className="rounded-(--radius-control) border border-border p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="flex items-center gap-2 text-base font-bold text-ink-950">
                      {c.programme.title}
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        <CheckCircle2 className="size-3" aria-hidden /> Access active
                      </span>
                    </p>
                    {c.programme.summary && <p className="mt-1 text-sm text-ink-600">{c.programme.summary}</p>}
                    <p className="mt-1 text-xs text-ink-500">Access since {dateFmt.format(c.grantedAt)}</p>
                  </div>
                  <Link href={`/portal/courses/${c.programme.slug}`} className={buttonClasses({ size: "sm", className: "shrink-0" })}>
                    Open course <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </div>
                {c.programme.batches.length > 0 && (
                  <p className="mt-3 flex items-start gap-2 text-sm text-ink-600">
                    <CalendarDays className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
                    {c.programme.batches.map((b) => b.name + (b.schedule ? ` (${b.schedule})` : "")).join(" · ")}
                  </p>
                )}
                {c.programme.announcements.length > 0 && (
                  <div className="mt-3 rounded-lg bg-ink-50 p-3">
                    <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-ink-500 uppercase">
                      <Megaphone className="size-3.5" aria-hidden /> Latest announcement
                    </p>
                    <p className="mt-1 text-sm font-semibold text-ink-900">{c.programme.announcements[0].title}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {revoked.length > 0 && (
          <div className="mt-4 rounded-(--radius-control) border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="size-4" aria-hidden /> Access to {revoked.map((c) => c.programme.title).join(", ")} is not active.
            </p>
            <p className="mt-1">If you think this is a mistake, use the help form below.</p>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Have an activation code?" icon={Lock}>
          <RedeemForm />
        </Card>
        <Card title="Need help from AIDA staff?" icon={LifeBuoy}>
          <p className="mb-4 text-sm text-ink-600">
            For a lost or incorrect code, a change of Gmail address, payment checks or access problems. Quick questions? Try Ask AIDA.
          </p>
          <HelpForm />
        </Card>
      </div>
    </div>
  );
}

async function Portal({ searchParams }: { searchParams: SearchParams }) {
  const [student, sp] = await Promise.all([getPortalStudent(), searchParams]);
  if (student) return <SignedIn student={student} />;
  const notice = sp.signin === "failed" ? "failed" : sp.signin === "unavailable" ? "unavailable" : sp.signedout === "1" ? "signedout" : undefined;
  return <SignedOut notice={notice} />;
}

function Loading() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading">
      <div className="h-24 animate-pulse rounded-(--radius-card) bg-ink-200/60" />
      <div className="h-56 animate-pulse rounded-(--radius-card) bg-ink-200/60" />
    </div>
  );
}

export default function PortalPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <PageHeader eyebrow="Student Portal" title="Your AIDA courses" lead="Sign in with Google to open the courses you have enrolled in: recordings, materials, schedule and announcements." />
      <Container className="py-10 sm:py-14">
        <Suspense fallback={<Loading />}>
          <Portal searchParams={searchParams} />
        </Suspense>
        <p className="mt-10 text-center text-sm text-ink-500">
          <Link href="/" className="font-semibold text-brand-700 underline underline-offset-2">
            ← Back to the AIDA website
          </Link>
        </p>
      </Container>
    </>
  );
}
