import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/ui/primitives";
import { getDb } from "@/lib/db";
import { getAccessibleCourse } from "@/features/portal/access";
import { getCourseContent } from "@/features/portal/content";
import { CourseView } from "@/features/portal/course-view";
import { BackLink, NoAccess, portalLinks } from "@/features/portal/no-access";
import { getPortalStudent } from "@/features/portal/session";

export const metadata: Metadata = { title: "My course", robots: { index: false } };

async function Course({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, student] = await Promise.all([params, getPortalStudent()]);
  if (!student) return <NoAccess signedIn={false} />;
  const db = getDb();
  const course = /^[a-z0-9-]{1,80}$/.test(slug) ? await getAccessibleCourse(db, student.id, slug) : null;
  if (!course) return <NoAccess signedIn />;
  return (
    <>
      <BackLink href="/portal">My courses</BackLink>
      <CourseView course={course} content={await getCourseContent(db, course.id)} links={portalLinks(course.slug)} />
    </>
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
