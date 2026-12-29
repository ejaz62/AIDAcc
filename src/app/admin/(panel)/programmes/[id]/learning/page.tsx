import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ExternalLink, Eye } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { isPlaceholder } from "@/content/course-structure";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/features/admin/session";
import { formatDate, formatDateTime, LoadingPanel, Panel } from "@/features/admin/ui";
import { idSchema } from "@/features/portal/admin";
import { ALLOWED_EXTENSIONS, batchDates, formatBytes, getEditableContent, materialReady, type EditableContent } from "@/features/portal/content";
import { AddPanel, AnnouncementForm, BatchForm, ContentItem, LessonForm, MaterialForm, ModuleForm, StarterStructureButton } from "@/features/portal/content-forms";
import { CATEGORY_LABELS } from "@/features/portal/content-types";

export const metadata: Metadata = { title: "Course content" };

type Material = EditableContent["looseMaterials"][number];
type Places = React.ComponentProps<typeof MaterialForm>["places"];

function MaterialItems({ programmeId, items, places, hiddenBy }: { programmeId: string; items: Material[]; places: Places; hiddenBy?: "module" | "lesson" }) {
  return (
    <ul className="divide-y divide-border">
      {items.map((m, i) => {
        const ready = materialReady(m);
        const source = m.kind === "FILE" || m.kind === "TEXT" ? m.kind : "LINK";
        const what = !ready ? "Empty: add the content" : m.kind === "FILE" ? `${m.fileName} · ${formatBytes(m.fileSize ?? 0)}` : m.kind === "TEXT" ? "Written in the portal" : "Link";
        return (
          <li key={m.id} className="py-2">
            <ContentItem
              programmeId={programmeId}
              type="material"
              id={m.id}
              title={m.title}
              published={m.published}
              hiddenBy={hiddenBy}
              first={i === 0}
              last={i === items.length - 1}
              badge={<span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700 ring-1 ring-brand-200 ring-inset">{CATEGORY_LABELS[m.category]}</span>}
              meta={
                <span className={ready ? "" : "font-medium text-amber-800"}>
                  {what}
                  {ready && m.kind !== "TEXT" && (
                    <a href={`/api/admin/course-material/${m.id}`} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
                      Check it <ExternalLink className="size-3" aria-hidden />
                    </a>
                  )}
                </span>
              }
              form={
                <MaterialForm
                  programmeId={programmeId}
                  places={places}
                  place={m.lessonId ? `lesson:${m.lessonId}` : m.moduleId ? `module:${m.moduleId}` : ""}
                  accept={ALLOWED_EXTENSIONS}
                  item={{ id: m.id, title: m.title, category: m.category, source, description: m.description, url: m.url, body: m.body, fileName: m.fileName }}
                />
              }
            />
          </li>
        );
      })}
    </ul>
  );
}

async function Learning({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const db = getDb();
  const course = await db.programme.findUnique({ where: { id }, select: { id: true, title: true, _count: { select: { entitlements: { where: { status: "ACTIVE" } } } } } });
  if (!course) notFound();
  const [{ modules, looseMaterials, totals }, announcements, batches] = await Promise.all([
    getEditableContent(db, id),
    db.courseAnnouncement.findMany({ where: { programmeId: id }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.courseBatch.findMany({ where: { programmeId: id }, orderBy: [{ startsOn: "asc" }, { createdAt: "asc" }] }),
  ]);
  const places: Places = modules.map((m) => ({ id: m.id, title: m.title, lessons: m.lessons.map((l) => ({ id: l.id, title: l.title })) }));
  const moduleOptions = modules.map((m) => ({ id: m.id, title: m.title }));
  const lessons = modules.flatMap((m) => m.lessons);
  const students = course._count.entitlements;
  const addItem = (label: string, place: string) => (
    <AddPanel label={label}>
      <MaterialForm programmeId={id} places={places} place={place} accept={ALLOWED_EXTENSIONS} />
    </AddPanel>
  );

  return (
    <>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-ink-950 sm:text-3xl">Course content</h1>
          <p className="mt-1 text-muted">{course.title}</p>
          <p className="mt-1 text-sm text-muted">
            {modules.length} {modules.length === 1 ? "module" : "modules"}, {lessons.length} {lessons.length === 1 ? "lesson" : "lessons"}, {totals.ready} of {totals.items} items have content. {students} {students === 1 ? "student has" : "students have"} access.
          </p>
        </div>
        <Link href={`/admin/programmes/${id}/learning/preview`} className={buttonClasses({ variant: "secondary", size: "sm", className: "h-10 shrink-0 self-start" })}>
          <Eye className="size-4" aria-hidden /> Preview as a student
        </Link>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <Panel title="Modules, lessons and materials">
            <p className="mb-5 text-sm text-ink-600">New content stays hidden until you show it. Students see an item only when its module and lesson are also shown.</p>
            {modules.length === 0 && (
              <div className="mb-5 rounded-(--radius-control) border border-dashed border-ink-300 p-5">
                <p className="mb-4 text-sm text-ink-700">
                  Start with the confirmed curriculum: 7 modules and 3 Claude course preparation modules, each with one empty lesson and places for notes, a download, project files, a template and an exercise. All of it starts hidden.
                </p>
                <StarterStructureButton programmeId={id} />
              </div>
            )}
            <div className="space-y-4">
              {modules.map((mod, i) => (
                <ContentItem
                  key={mod.id}
                  programmeId={id}
                  type="module"
                  id={mod.id}
                  title={mod.title}
                  published={mod.published}
                  first={i === 0}
                  last={i === modules.length - 1}
                  className="rounded-(--radius-control) border border-border bg-ink-50/50 p-3 sm:p-4"
                  meta={`${mod.lessons.length} ${mod.lessons.length === 1 ? "lesson" : "lessons"}${mod.materials.length ? `, ${mod.materials.length} module ${mod.materials.length === 1 ? "item" : "items"}` : ""}`}
                  form={<ModuleForm programmeId={id} item={{ id: mod.id, title: mod.title, description: mod.description }} />}
                >
                  <div className="space-y-3">
                    {mod.lessons.map((l, j) => (
                      <ContentItem
                        key={l.id}
                        programmeId={id}
                        type="lesson"
                        id={l.id}
                        title={l.title}
                        published={l.published}
                        hiddenBy={mod.published ? undefined : "module"}
                        first={j === 0}
                        last={j === mod.lessons.length - 1}
                        className="rounded-(--radius-control) border border-border bg-surface p-3 sm:p-4"
                        meta={`${isPlaceholder(l.title) ? "Placeholder. " : ""}${l.body ? "Lesson text added" : "No lesson text yet"}, ${l.materials.length} ${l.materials.length === 1 ? "item" : "items"}`}
                        form={<LessonForm programmeId={id} modules={moduleOptions} moduleId={mod.id} item={{ id: l.id, title: l.title, summary: l.summary, body: l.body }} />}
                      >
                        <MaterialItems programmeId={id} items={l.materials} places={places} hiddenBy={!mod.published ? "module" : !l.published ? "lesson" : undefined} />
                        <div className="mt-3">{addItem("Add an item to this lesson", `lesson:${l.id}`)}</div>
                      </ContentItem>
                    ))}
                    {mod.materials.length > 0 && (
                      <div className="rounded-(--radius-control) border border-border bg-surface p-3 sm:p-4">
                        <p className="mb-1 text-sm font-bold text-ink-950">Items for the whole module</p>
                        <MaterialItems programmeId={id} items={mod.materials} places={places} hiddenBy={mod.published ? undefined : "module"} />
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <AddPanel label="Add a lesson">
                        <LessonForm programmeId={id} modules={moduleOptions} moduleId={mod.id} />
                      </AddPanel>
                      {addItem("Add an item to this module", `module:${mod.id}`)}
                    </div>
                  </div>
                </ContentItem>
              ))}
              <AddPanel label="Add a module" primary>
                <ModuleForm programmeId={id} />
              </AddPanel>
            </div>
          </Panel>

          <Panel title="General materials">
            <p className="mb-3 text-sm text-ink-600">Items for the whole course, not tied to one module.</p>
            <MaterialItems programmeId={id} items={looseMaterials} places={places} />
            <div className="mt-3">{addItem("Add a general item", "")}</div>
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          <Panel title="Announcements">
            <p className="mb-3 text-sm text-ink-600">Students see these straight away.</p>
            <ul className="mb-4 space-y-3">
              {announcements.map((a) => (
                <li key={a.id} className="rounded-(--radius-control) bg-ink-50 p-3">
                  <ContentItem
                    programmeId={id}
                    type="announcement"
                    id={a.id}
                    title={a.title}
                    meta={<><span dir="auto" className="block whitespace-pre-line">{a.body}</span><span className="mt-1 block text-xs text-ink-500">{a.authorEmail} · {formatDateTime(a.createdAt)}</span></>}
                    form={<AnnouncementForm programmeId={id} item={a} />}
                  />
                </li>
              ))}
            </ul>
            <AddPanel label="Write an announcement"><AnnouncementForm programmeId={id} /></AddPanel>
          </Panel>
          <Panel title="Batches and class times">
            <ul className="mb-4 space-y-3">
              {batches.map((b) => (
                <li key={b.id} className="rounded-(--radius-control) bg-ink-50 p-3">
                  <ContentItem
                    programmeId={id}
                    type="batch"
                    id={b.id}
                    title={b.name}
                    meta={[batchDates(b, formatDate), b.schedule].filter(Boolean).join(" · ")}
                    form={<BatchForm programmeId={id} item={{ ...b, startsOn: b.startsOn?.toISOString().slice(0, 10) ?? "", endsOn: b.endsOn?.toISOString().slice(0, 10) ?? "" }} />}
                  />
                </li>
              ))}
            </ul>
            <AddPanel label="Add a batch"><BatchForm programmeId={id} /></AddPanel>
          </Panel>
          <Panel title="Course description and fees">
            <p className="text-sm text-ink-600">The introduction, duration and fees shown to students come from the course details.</p>
            <Link href={`/admin/programmes/${id}`} className="mt-3 inline-flex text-sm font-semibold text-brand-700 hover:underline">
              Edit course details →
            </Link>
          </Panel>
        </div>
      </div>
    </>
  );
}

export default function LearningPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <Link href="/admin/course-content" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
        <ArrowLeft className="size-4" aria-hidden /> All courses
      </Link>
      <Suspense fallback={<LoadingPanel rows={8} />}>
        <Learning params={params} />
      </Suspense>
    </>
  );
}
