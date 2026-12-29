import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, ChevronRight, Dumbbell, Download, ExternalLink, FileText, FolderCode, Info, LayoutTemplate, Megaphone, NotebookText, PlayCircle, type LucideIcon } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { ClassSchedule } from "@/components/shared/class-schedule";
import { PROGRAMME_SLUG } from "@/content/programme-facts";
import { KnowledgeMarkdown } from "@/features/knowledge/knowledge-content";
import { batchDates, formatBytes, type CourseContent, type LessonContent, type StudentMaterial } from "./content";
import { CATEGORY_LABELS, type MaterialCategory } from "./content-types";

/*
 * What a student sees inside a course. Used by the Student Portal and by the staff preview, which differ
 * only in where the links lead. Private web addresses are never part of what these components receive.
 */

export type CourseLinks = { course: string; lesson: (id: string) => string; material: (id: string) => string };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });

const ICONS: Record<MaterialCategory, LucideIcon> = {
  NOTES: NotebookText,
  RECORDING: PlayCircle,
  DOWNLOAD: Download,
  PROJECT_FILE: FolderCode,
  TEMPLATE: LayoutTemplate,
  EXERCISE: Dumbbell,
  LINK: ExternalLink,
};

function HiddenTag() {
  return <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200 ring-inset">Hidden from students</span>;
}

function MaterialItem({ m, links }: { m: StudentMaterial; links: CourseLinks }) {
  const Icon = ICONS[m.category];
  const isFile = m.kind === "FILE";
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 gap-3">
          <Icon className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
          <div className="min-w-0">
            <p dir="auto" className="font-semibold break-words text-ink-900">{m.title}</p>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-500">
              <span className="font-semibold text-brand-700">{CATEGORY_LABELS[m.category]}</span>
              {isFile && m.fileName && <span className="break-all">{m.fileName}{m.fileSize ? ` · ${formatBytes(m.fileSize)}` : ""}</span>}
              {!m.published && <HiddenTag />}
            </p>
            {m.description && <p dir="auto" className="mt-1 text-sm break-words whitespace-pre-line text-ink-600">{m.description}</p>}
          </div>
        </div>
        {m.kind !== "TEXT" &&
          (m.ready ? (
            // A plain link: the address is a download or a redirect, not a page.
            <a href={links.material(m.id)} target={isFile ? undefined : "_blank"} rel="noopener noreferrer" aria-label={`${isFile ? "Download" : m.kind === "RECORDING" ? "Watch" : "Open"} ${m.title}`} className={buttonClasses({ variant: "secondary", size: "sm", className: "h-10 shrink-0 self-start sm:self-auto" })}>
              {isFile ? <Download className="size-4" aria-hidden /> : m.kind === "RECORDING" ? <PlayCircle className="size-4" aria-hidden /> : <ExternalLink className="size-4" aria-hidden />}
              {isFile ? "Download" : m.kind === "RECORDING" ? "Watch" : "Open"}
            </a>
          ) : (
            <span className="text-sm text-ink-500">Coming soon</span>
          ))}
      </div>
      {m.body && (
        <details className="mt-3 rounded-(--radius-control) border border-border bg-ink-50 sm:ml-8">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-brand-700">Read {m.title}</summary>
          <div dir="auto" className="overflow-x-auto border-t border-border bg-surface px-4 py-4 break-words">
            <KnowledgeMarkdown>{m.body}</KnowledgeMarkdown>
          </div>
        </details>
      )}
    </li>
  );
}

function MaterialList({ items, links }: { items: StudentMaterial[]; links: CourseLinks }) {
  return <ul className="divide-y divide-border">{items.map((m) => <MaterialItem key={m.id} m={m} links={links} />)}</ul>;
}

function Section({ title, icon: Icon, children }: { title: string; icon: LucideIcon; children: React.ReactNode }) {
  return (
    <section className="rounded-(--radius-card) border border-border bg-surface p-5 shadow-sm sm:p-7">
      <h2 className="mb-4 flex items-center gap-2.5 text-lg font-bold text-ink-950">
        <Icon className="size-5 shrink-0 text-brand-600" aria-hidden /> {title}
      </h2>
      {children}
    </section>
  );
}

const NoShare = () => <p className="text-xs text-ink-500">These materials are for enrolled students only. Please don&apos;t share links or files.</p>;

type CourseDetails = { slug: string; title: string; summary: string | null; overview: string | null; duration: string | null; studyFormat: string | null };

export function CourseView({ course, content, links }: { course: CourseDetails; content: CourseContent; links: CourseLinks }) {
  const { modules, looseMaterials, announcements, batches } = content;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold break-words text-ink-950 sm:text-4xl">{course.title}</h1>
        {course.summary && <p className="mt-2 max-w-3xl text-lg text-ink-600">{course.summary}</p>}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Section title="Lessons and materials" icon={BookOpen}>
            {modules.length === 0 && looseMaterials.length === 0 && (
              <p className="rounded-(--radius-control) border border-dashed border-ink-300 px-4 py-8 text-center text-ink-600">
                Lessons and materials will appear here as AIDA adds them during your course.
              </p>
            )}
            <div className="space-y-5">
              {modules.map((mod, i) => (
                <div key={mod.id} className="rounded-(--radius-control) border border-border p-4 sm:p-5">
                  <p className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-brand-700 uppercase">Module {i + 1} {!mod.published && <HiddenTag />}</p>
                  <h3 dir="auto" className="mt-1 text-lg font-bold break-words text-ink-950">{mod.title}</h3>
                  {mod.description && <p dir="auto" className="mt-1 text-sm break-words whitespace-pre-line text-ink-600">{mod.description}</p>}
                  {mod.lessons.length > 0 && (
                    <ul className="mt-4 space-y-2">
                      {mod.lessons.map((l) => {
                        const kinds = [...new Set(l.materials.map((m) => CATEGORY_LABELS[m.category]))];
                        return (
                          <li key={l.id}>
                            <Link href={links.lesson(l.id)} className="flex items-center gap-3 rounded-(--radius-control) bg-ink-50 px-4 py-3 transition-colors hover:bg-brand-50">
                              <span className="min-w-0 flex-1">
                                <span dir="auto" className="block font-semibold break-words text-ink-900">{l.title}</span>
                                {l.summary && <span dir="auto" className="block text-sm break-words text-ink-600">{l.summary}</span>}
                                {kinds.length > 0 && <span className="mt-0.5 block text-xs text-ink-500">{kinds.join(" · ")}</span>}
                              </span>
                              {!l.published && <HiddenTag />}
                              <ChevronRight className="size-5 shrink-0 text-brand-600" aria-hidden />
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {mod.materials.length > 0 && <div className="mt-4 border-t border-border pt-4"><MaterialList items={mod.materials} links={links} /></div>}
                  {mod.lessons.length === 0 && mod.materials.length === 0 && <p className="mt-2 text-sm text-ink-500">Lessons for this module will be added soon.</p>}
                </div>
              ))}
              {looseMaterials.length > 0 && (
                <div className="rounded-(--radius-control) border border-border p-4 sm:p-5">
                  <h3 className="mb-4 text-lg font-bold text-ink-950">General materials</h3>
                  <MaterialList items={looseMaterials} links={links} />
                </div>
              )}
              <NoShare />
            </div>
          </Section>

          <Section title="About this course" icon={Info}>
            {course.overview ? (
              <p className="whitespace-pre-line text-ink-700">{course.overview}</p>
            ) : (
              <p className="text-ink-600">
                See the <Link href="/programme" className="font-semibold text-brand-700 underline">programme page</Link> and{" "}
                <Link href="/curriculum" className="font-semibold text-brand-700 underline">curriculum</Link>.
              </p>
            )}
          </Section>
        </div>

        <div className="min-w-0 space-y-6">
          <Section title="Announcements" icon={Megaphone}>
            {announcements.length === 0 ? (
              <p className="text-sm text-ink-600">No announcements yet.</p>
            ) : (
              <ul className="space-y-4">
                {announcements.map((a) => (
                  <li key={a.id} dir="auto">
                    <p className="font-semibold break-words text-ink-900">{a.title}</p>
                    <p className="text-xs text-ink-500">{dateFmt.format(a.createdAt)}</p>
                    <p className="mt-1 text-sm break-words whitespace-pre-line text-ink-700">{a.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Schedule" icon={CalendarDays}>
            <dl className="space-y-2 text-sm">
              {([["Duration", course.duration], ["Format", course.slug === PROGRAMME_SLUG ? null : course.studyFormat]] as const).map(([label, value]) =>
                value ? (
                  <div key={label}>
                    <dt className="font-semibold text-ink-800">{label}</dt>
                    <dd className="text-ink-600">{value}</dd>
                  </div>
                ) : null,
              )}
            </dl>
            {course.slug === PROGRAMME_SLUG && <ClassSchedule compact className="mt-3" />}
            {batches.length > 0 ? (
              <ul className="mt-3 space-y-2 text-sm">
                {batches.map((b) => {
                  const dates = batchDates(b, (d) => dateFmt.format(d));
                  return (
                    <li key={b.id} className="rounded-lg bg-ink-50 p-3 break-words">
                      <p className="font-semibold text-ink-900">{b.name}</p>
                      {dates && <p className="text-ink-600">{dates}</p>}
                      {b.schedule && <p className="text-ink-600">{b.schedule}</p>}
                      {b.notes && <p className="whitespace-pre-line text-ink-500">{b.notes}</p>}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-ink-600">AIDA staff will confirm your batch start date and, for Lahore classes, your group and class time.</p>
            )}
          </Section>
        </div>
      </div>
    </div>
  );
}

export function LessonView({ lesson, links }: { lesson: LessonContent; links: CourseLinks }) {
  return (
    <article className="mx-auto max-w-4xl space-y-6">
      <header>
        <p dir="auto" className="text-sm font-semibold break-words text-brand-700">{lesson.module.title}</p>
        <h1 dir="auto" className="mt-1 text-3xl font-extrabold break-words text-ink-950">{lesson.title}</h1>
        {lesson.summary && <p dir="auto" className="mt-2 text-lg break-words text-ink-600">{lesson.summary}</p>}
        {!(lesson.published && lesson.module.published) && <p className="mt-2"><HiddenTag /></p>}
      </header>
      {lesson.body && (
        <div dir="auto" className="overflow-x-auto rounded-(--radius-card) border border-border bg-surface p-5 break-words shadow-sm sm:p-8">
          <KnowledgeMarkdown>{lesson.body}</KnowledgeMarkdown>
        </div>
      )}
      {lesson.materials.length > 0 && (
        <Section title="Lesson materials" icon={FileText}>
          <MaterialList items={lesson.materials} links={links} />
          <div className="mt-4"><NoShare /></div>
        </Section>
      )}
      {!lesson.body && lesson.materials.length === 0 && (
        <p className="rounded-(--radius-card) border border-dashed border-ink-300 px-4 py-10 text-center text-ink-600">AIDA will add this lesson&apos;s content soon.</p>
      )}
      <nav aria-label="Lessons" className="grid gap-3 sm:grid-cols-2">
        {lesson.previous ? (
          <Link href={links.lesson(lesson.previous.id)} className="rounded-(--radius-control) border border-border bg-surface p-4 hover:border-brand-400">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-500"><ArrowLeft className="size-3.5" aria-hidden /> Previous lesson</span>
            <span dir="auto" className="mt-1 block font-semibold break-words text-ink-900">{lesson.previous.title}</span>
          </Link>
        ) : <span className="hidden sm:block" />}
        {lesson.next && (
          <Link href={links.lesson(lesson.next.id)} className="rounded-(--radius-control) border border-border bg-surface p-4 hover:border-brand-400 sm:text-right">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-500 sm:justify-end">Next lesson <ArrowRight className="size-3.5" aria-hidden /></span>
            <span dir="auto" className="mt-1 block font-semibold break-words text-ink-900">{lesson.next.title}</span>
          </Link>
        )}
      </nav>
    </article>
  );
}
