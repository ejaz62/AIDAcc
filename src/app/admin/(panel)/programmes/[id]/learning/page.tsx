import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, ExternalLink, FileText, PlayCircle } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/features/admin/session";
import { formatDate, formatDateTime, LoadingPanel, Panel } from "@/features/admin/ui";
import { idSchema } from "@/features/portal/admin";
import { ALLOWED_EXTENSIONS, formatBytes, getCourseContent } from "@/features/portal/content";
import { AddAnnouncementForm, AddBatchForm, AddMaterialForm, AddModuleForm, DeleteItemButton } from "@/features/portal/admin-forms";

export const metadata: Metadata = { title: "Learning area" };

type Material = Awaited<ReturnType<typeof getCourseContent>>["looseMaterials"][number];

function MaterialItem({ programmeId, m }: { programmeId: string; m: Material }) {
  const Icon = m.kind === "RECORDING" ? PlayCircle : m.kind === "FILE" ? FileText : ExternalLink;
  return (
    <li className="flex items-start justify-between gap-3 py-2.5">
      <div className="flex min-w-0 gap-2.5">
        <Icon className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-ink-900">{m.title}</p>
          <p className="text-ink-500">
            {m.kind === "RECORDING" ? "Recording link" : m.kind === "LINK" ? "Web link" : `${m.fileName} · ${formatBytes(m.fileSize ?? 0)}`}
          </p>
        </div>
      </div>
      <DeleteItemButton programmeId={programmeId} type="material" id={m.id} what={`“${m.title}”`} />
    </li>
  );
}

async function Learning({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const db = getDb();
  const course = await db.programme.findUnique({ where: { id }, select: { id: true, title: true, _count: { select: { entitlements: { where: { status: "ACTIVE" } } } } } });
  if (!course) notFound();
  const { modules, looseMaterials, announcements, batches } = await getCourseContent(db, id);

  return (
    <>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-ink-950 sm:text-3xl">Learning area: {course.title}</h1>
        <p className="mt-1 text-muted">
          Only students with active access see this ({course._count.entitlements} {course._count.entitlements === 1 ? "student" : "students"} now). Recording
          links and files are never shown on public pages.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Lessons and materials">
            {modules.length === 0 && looseMaterials.length === 0 && (
              <p className="mb-4 text-sm text-ink-500">Nothing added yet. Students see a friendly “materials will appear here” message until you add some.</p>
            )}
            {modules.map((mod) => (
              <div key={mod.id} className="mb-5 rounded-(--radius-control) border border-border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-ink-950">{mod.title}</p>
                    {mod.description && <p className="text-sm whitespace-pre-line text-ink-600">{mod.description}</p>}
                  </div>
                  <DeleteItemButton programmeId={course.id} type="module" id={mod.id} what={`the lesson “${mod.title}” (its materials move to Other materials)`} />
                </div>
                {mod.materials.length > 0 ? (
                  <ul className="mt-2 divide-y divide-border">{mod.materials.map((m) => <MaterialItem key={m.id} programmeId={course.id} m={m} />)}</ul>
                ) : (
                  <p className="mt-2 text-sm text-ink-500">No materials in this lesson yet.</p>
                )}
              </div>
            ))}
            {looseMaterials.length > 0 && (
              <div className="mb-5 rounded-(--radius-control) border border-border p-4">
                <p className="font-bold text-ink-950">Other materials</p>
                <ul className="mt-2 divide-y divide-border">{looseMaterials.map((m) => <MaterialItem key={m.id} programmeId={course.id} m={m} />)}</ul>
              </div>
            )}
            <div className="grid gap-6 border-t border-border pt-5 lg:grid-cols-2">
              <div>
                <h3 className="mb-3 text-sm font-bold text-ink-900">Add a lesson</h3>
                <AddModuleForm programmeId={course.id} />
              </div>
              <div>
                <h3 className="mb-3 text-sm font-bold text-ink-900">Add a recording, link or file</h3>
                <AddMaterialForm programmeId={course.id} modules={modules.map((m) => ({ id: m.id, title: m.title }))} accept={ALLOWED_EXTENSIONS} />
              </div>
            </div>
          </Panel>

          <Panel title="Announcements">
            <AddAnnouncementForm programmeId={course.id} />
            {announcements.length > 0 && (
              <ul className="mt-6 space-y-3">
                {announcements.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 rounded-(--radius-control) bg-ink-50 p-4">
                    <div className="text-sm">
                      <p className="font-semibold text-ink-900">{a.title}</p>
                      <p className="mt-1 whitespace-pre-line text-ink-700">{a.body}</p>
                      <p className="mt-2 text-xs text-ink-500">
                        {a.authorEmail} · {formatDateTime(a.createdAt)}
                      </p>
                    </div>
                    <DeleteItemButton programmeId={course.id} type="announcement" id={a.id} what={`the announcement “${a.title}”`} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Batches and class schedule">
            {batches.length > 0 && (
              <ul className="mb-5 space-y-2">
                {batches.map((b) => (
                  <li key={b.id} className="flex items-start justify-between gap-3 rounded-(--radius-control) bg-ink-50 p-3 text-sm">
                    <div>
                      <p className="font-semibold text-ink-900">{b.name}</p>
                      {(b.startsOn || b.endsOn) && (
                        <p className="text-ink-600">
                          {b.startsOn ? formatDate(b.startsOn) : "?"} – {b.endsOn ? formatDate(b.endsOn) : "?"}
                        </p>
                      )}
                      {b.schedule && <p className="text-ink-600">{b.schedule}</p>}
                    </div>
                    <DeleteItemButton programmeId={course.id} type="batch" id={b.id} what={`the batch “${b.name}”`} />
                  </li>
                ))}
              </ul>
            )}
            <AddBatchForm programmeId={course.id} />
          </Panel>
          <Panel title="Course description and fees">
            <p className="text-sm text-ink-600">The introduction, duration and fees shown to students come from the course details.</p>
            <Link href={`/admin/programmes/${course.id}`} className="mt-3 inline-flex text-sm font-semibold text-brand-700 hover:underline">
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
      <Link href="/admin/programmes" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
        <ArrowLeft className="size-4" aria-hidden /> Programmes
      </Link>
      <Suspense fallback={<LoadingPanel rows={8} />}>
        <Learning params={params} />
      </Suspense>
    </>
  );
}
