import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Container } from "@/components/ui/primitives";
import { buttonClasses } from "@/components/ui/button";
import { getDb } from "@/lib/db";
import { getAccessibleCourse } from "@/features/portal/access";
import { getLesson } from "@/features/portal/content";
import { LessonView } from "@/features/portal/course-view";
import { BackLink, NoAccess, portalLinks } from "@/features/portal/no-access";
import { getPortalStudent } from "@/features/portal/session";

export const metadata: Metadata = { title: "Lesson", robots: { index: false } };

type Params = Promise<{ slug: string; lessonId: string }>;

async function Lesson({ params }: { params: Params }) {
  const [{ slug, lessonId }, student] = await Promise.all([params, getPortalStudent()]);
  if (!student) return <NoAccess signedIn={false} />;
  const db = getDb();
  const course = /^[a-z0-9-]{1,80}$/.test(slug) ? await getAccessibleCourse(db, student.id, slug) : null;
  if (!course) return <NoAccess signedIn />;
  const links = portalLinks(course.slug);
  const lesson = /^[a-z0-9]{20,40}$/i.test(lessonId) ? await getLesson(db, course.id, lessonId) : null;
  if (!lesson) {
    return (
      <div className="mx-auto max-w-xl rounded-(--radius-card) border border-border bg-surface p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-ink-950">This lesson isn&apos;t available</h1>
        <p className="mt-2 text-ink-600">It may have been moved or is being updated. Your course page lists every lesson that is open now.</p>
        <Link href={links.course} className={buttonClasses({ className: "mt-6" })}>Back to the course</Link>
      </div>
    );
  }
  return (
    <>
      <div className="mx-auto max-w-4xl"><BackLink href={links.course}>{course.title}</BackLink></div>
      <LessonView lesson={lesson} links={links} />
    </>
  );
}

export default function LessonPage({ params }: { params: Params }) {
  return (
    <Container className="py-10 sm:py-14">
      <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse rounded-(--radius-card) bg-ink-200/60" role="status" aria-label="Loading" />}>
        <Lesson params={params} />
      </Suspense>
    </Container>
  );
}
