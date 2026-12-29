import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/features/admin/session";
import { LoadingPanel } from "@/features/admin/ui";
import { idSchema } from "@/features/portal/admin";
import { getCourseContent, getLesson } from "@/features/portal/content";
import { CourseView, LessonView, type CourseLinks } from "@/features/portal/course-view";
import { BackLink } from "@/features/portal/no-access";

export const metadata: Metadata = { title: "Preview course" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function Preview({ params, searchParams }: Props) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!idSchema.safeParse(id).success) notFound();
  const db = getDb();
  const course = await db.programme.findUnique({ where: { id } });
  if (!course) notFound();

  const all = sp.hidden === "1";
  const base = `/admin/programmes/${id}/learning/preview`;
  const href = (lesson: string | null, hidden: boolean) => {
    const q = new URLSearchParams({ ...(lesson && { lesson }), ...(hidden && { hidden: "1" }) }).toString();
    return q ? `${base}?${q}` : base;
  };
  const links: CourseLinks = { course: href(null, all), lesson: (l) => href(l, all), material: (m) => `/api/admin/course-material/${m}` };
  const lessonId = idSchema.safeParse(sp.lesson).data ?? null;
  const lesson = lessonId ? await getLesson(db, id, lessonId, { all }) : null;

  return (
    <>
      <BackLink href={`/admin/programmes/${id}/learning`}>Edit course content</BackLink>
      <div className="mb-8 flex flex-col gap-2 rounded-(--radius-control) border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900 sm:flex-row sm:items-center sm:justify-between">
        <p>{all ? "Preview including hidden content. Students do not see items marked “Hidden from students”." : "This is exactly what enrolled students see now."}</p>
        <Link href={href(lessonId, !all)} className="font-semibold underline">{all ? "Show only what students see" : "Include hidden content"}</Link>
      </div>
      {lessonId && <BackLink href={links.course}>{course.title}</BackLink>}
      {lesson ? (
        <LessonView lesson={lesson} links={links} />
      ) : lessonId ? (
        <p className="text-ink-600">Students can&apos;t see this lesson at the moment.</p>
      ) : (
        <CourseView course={course} content={await getCourseContent(db, id, { all })} links={links} />
      )}
    </>
  );
}

export default function PreviewPage(props: Props) {
  return (
    <Suspense fallback={<LoadingPanel rows={8} />}>
      <Preview {...props} />
    </Suspense>
  );
}
