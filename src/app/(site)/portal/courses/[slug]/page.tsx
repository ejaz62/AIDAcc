import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, CalendarDays, Download, ExternalLink, FileText, Info, Lock, Megaphone, PlayCircle } from "lucide-react";
import { Container } from "@/components/ui/primitives";
import { buttonClasses } from "@/components/ui/button";
import { getDb } from "@/lib/db";
import { getAccessibleCourse } from "@/features/portal/access";
import { formatBytes, getCourseContent } from "@/features/portal/content";
import { getPortalStudent } from "@/features/portal/session";

export const metadata: Metadata = { title: "My course", robots: { index: false } };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

type Material = Awaited<ReturnType<typeof getCourseContent>>["looseMaterials"][number];

function MaterialRow({ m }: { m: Material }) {
  const Icon = m.kind === "RECORDING" ? PlayCircle : m.kind === "FILE" ? FileText : ExternalLink;
  const action = m.kind === "RECORDING" ? "Watch" : m.kind === "FILE" ? "Download" : "Open";
  return (
    <li className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 gap-3">
        <Icon className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
        <div className="min-w-0">
          <p className="font-semibold text-ink-900">{m.title}</p>
          {m.description && <p className="text-sm text-ink-600">{m.description}</p>}
          {m.kind === "FILE" && m.fileName && (
            <p className="text-xs text-ink-500">
              {m.fileName}
              {m.fileSize ? ` · ${formatBytes(m.fileSize)}` : ""}
            </p>
          )}
        </div>
      </div>
      <a
        href={`/portal/material/${m.id}`}
        target={m.kind === "FILE" ? undefined : "_blank"}
        rel="noopener noreferrer"
        className={buttonClasses({ variant: "secondary", size: "sm", className: "shrink-0" })}
      >
        {m.kind === "FILE" ? <Download className="size-4" aria-hidden /> : <ExternalLink className="size-4" aria-hidden />} {action}
      </a>
    </li>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: typeof Info; children: React.ReactNode }) {
  return (
    <section className="rounded-(--radius-card) border border-border bg-surface p-5 shadow-sm sm:p-7">
      <h2 className="mb-3 flex items-center gap-2.5 text-lg font-bold text-ink-950">
        <Icon className="size-5 text-brand-600" aria-hidden /> {title}
      </h2>
      {children}
    </section>
  );
}

function NoAccess({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="mx-auto max-w-xl rounded-(--radius-card) border border-border bg-surface p-8 text-center shadow-sm">
      <Lock className="mx-auto size-10 text-brand-600" aria-hidden />
      <h1 className="mt-4 text-2xl font-bold text-ink-950">{signedIn ? "This course isn't unlocked for your account" : "Please sign in"}</h1>
      <p className="mt-2 text-ink-600">
        {signedIn
          ? "Course content is only for enrolled students. If you have an activation code, enter it in the Student Portal. Make sure you signed in with the Gmail address AIDA sent it to."
          : "Sign in with Google in the Student Portal to open your course."}
      </p>
      <Link href="/portal" className={buttonClasses({ className: "mt-6" })}>
        Go to the Student Portal
      </Link>
    </div>
  );
}

async function Course({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, student] = await Promise.all([params, getPortalStudent()]);
  if (!student) return <NoAccess signedIn={false} />;
  const db = getDb();
  const course = /^[a-z0-9-]{1,80}$/.test(slug) ? await getAccessibleCourse(db, student.id, slug) : null;
  if (!course) return <NoAccess signedIn />;
  const { modules, looseMaterials, announcements, batches } = await getCourseContent(db, course.id);
  const hasMaterials = modules.some((m) => m.materials.length) || looseMaterials.length > 0;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/portal" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> My courses
        </Link>
        <h1 className="mt-3 text-3xl font-extrabold text-ink-950 sm:text-4xl">{course.title}</h1>
        {course.summary && <p className="mt-2 max-w-3xl text-lg text-ink-600">{course.summary}</p>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Course introduction" icon={Info}>
            {course.overview ? (
              <p className="whitespace-pre-line text-ink-700">{course.overview}</p>
            ) : (
              <p className="text-ink-600">
                See the <Link href="/programme" className="font-semibold text-brand-700 underline">programme page</Link> and{" "}
                <Link href="/curriculum" className="font-semibold text-brand-700 underline">curriculum</Link>.
              </p>
            )}
          </Section>

          <Section title="Lessons, recordings and materials" icon={PlayCircle}>
            {!hasMaterials && (
              <p className="rounded-(--radius-control) border border-dashed border-ink-300 px-4 py-8 text-center text-ink-600">
                Recordings and materials will appear here as AIDA adds them during your course.
              </p>
            )}
            {modules.map((mod) => (
              <div key={mod.id} className="mt-4 first:mt-0">
                <h3 className="font-bold text-ink-950">{mod.title}</h3>
                {mod.description && <p className="mt-1 text-sm whitespace-pre-line text-ink-600">{mod.description}</p>}
                {mod.materials.length > 0 ? (
                  <ul className="divide-y divide-border">{mod.materials.map((m) => <MaterialRow key={m.id} m={m} />)}</ul>
                ) : (
                  <p className="mt-2 text-sm text-ink-500">Materials for this lesson will be added soon.</p>
                )}
              </div>
            ))}
            {looseMaterials.length > 0 && (
              <div className="mt-4 first:mt-0">
                {modules.length > 0 && <h3 className="font-bold text-ink-950">Other materials</h3>}
                <ul className="divide-y divide-border">{looseMaterials.map((m) => <MaterialRow key={m.id} m={m} />)}</ul>
              </div>
            )}
            <p className="mt-4 text-xs text-ink-500">These materials are for enrolled students only. Please don&apos;t share links or files.</p>
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Schedule" icon={CalendarDays}>
            <dl className="space-y-2 text-sm">
              {course.duration && (
                <div>
                  <dt className="font-semibold text-ink-800">Duration</dt>
                  <dd className="text-ink-600">{course.duration}</dd>
                </div>
              )}
              {course.studyFormat && (
                <div>
                  <dt className="font-semibold text-ink-800">Format</dt>
                  <dd className="text-ink-600">{course.studyFormat}</dd>
                </div>
              )}
            </dl>
            {batches.length > 0 ? (
              <ul className="mt-3 space-y-2 text-sm">
                {batches.map((b) => (
                  <li key={b.id} className="rounded-lg bg-ink-50 p-3">
                    <p className="font-semibold text-ink-900">{b.name}</p>
                    {(b.startsOn || b.endsOn) && (
                      <p className="text-ink-600">
                        {b.startsOn ? dateFmt.format(b.startsOn) : "?"} – {b.endsOn ? dateFmt.format(b.endsOn) : "?"}
                      </p>
                    )}
                    {b.schedule && <p className="text-ink-600">{b.schedule}</p>}
                    {b.notes && <p className="text-ink-500">{b.notes}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              !course.duration && <p className="text-sm text-ink-600">Batch details will be shared by AIDA.</p>
            )}
          </Section>

          <Section title="Announcements" icon={Megaphone}>
            {announcements.length === 0 ? (
              <p className="text-sm text-ink-600">No announcements yet.</p>
            ) : (
              <ul className="space-y-4">
                {announcements.map((a) => (
                  <li key={a.id}>
                    <p className="font-semibold text-ink-900">{a.title}</p>
                    <p className="text-xs text-ink-500">{dateFmt.format(a.createdAt)}</p>
                    <p className="mt-1 text-sm whitespace-pre-line text-ink-700">{a.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

export default function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Container className="py-10 sm:py-14">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-(--radius-card) bg-ink-200/60" role="status" aria-label="Loading" />}>
        <Course params={params} />
      </Suspense>
    </Container>
  );
}
