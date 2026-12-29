import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/features/admin/session";
import { AdminPageHeader, LoadingPanel } from "@/features/admin/ui";

export const metadata: Metadata = { title: "Course content" };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

async function Courses() {
  await requireAdmin();
  const courses = await getDb().programme.findMany({
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
    select: { id: true, title: true, _count: { select: { modules: true, lessons: true, materials: true, entitlements: { where: { status: "ACTIVE" } } } } },
  });
  if (courses.length === 0) return <p className="text-ink-600">Add a programme first, under Programmes.</p>;
  return (
    <ul className="divide-y divide-border rounded-(--radius-card) border border-border bg-surface">
      {courses.map(({ id, title, _count: c }) => (
        <li key={id}>
          <Link href={`/admin/programmes/${id}/learning`} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-ink-50">
            <span className="min-w-0">
              <span className="block font-semibold text-ink-950">{title}</span>
              <span className="block text-sm text-ink-600">
                {[count(c.modules, "module", "modules"), count(c.lessons, "lesson", "lessons"), count(c.materials, "item", "items"), count(c.entitlements, "student", "students")].join(" · ")}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-brand-600" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function CourseContentPage() {
  return (
    <>
      <AdminPageHeader title="Course content" lead="Lessons, notes, downloads, project files, templates and exercises for enrolled students." />
      <Suspense fallback={<LoadingPanel rows={3} />}>
        <Courses />
      </Suspense>
    </>
  );
}
