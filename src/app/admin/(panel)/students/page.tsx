import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Search } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/form";
import { getDb } from "@/lib/db";
import { cn } from "@/lib/cn";
import { requireAdmin } from "@/features/admin/session";
import { AdminPageHeader, formatDate, LoadingPanel, Pagination, StatusBadge } from "@/features/admin/ui";
import { listStudents, studentFiltersSchema } from "@/features/portal/admin";

export const metadata: Metadata = { title: "Students" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Results({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const filters = studentFiltersSchema.parse(await searchParams);
  const { items, total, page, pageCount } = await listStudents(getDb(), filters);
  return (
    <>
      <form method="get" role="search" className="mb-5 flex gap-3 rounded-(--radius-card) border border-border bg-surface p-4">
        <label className="relative flex-1">
          <span className="sr-only">Search by name or Gmail</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <input name="q" defaultValue={filters.q} placeholder="Search name or Gmail" className={cn(inputClasses(), "py-2.5 pl-10")} />
        </label>
        <button type="submit" className={buttonClasses({ size: "md" })}>
          Search
        </button>
      </form>
      <p className="mb-3 text-sm text-muted">
        {total} {total === 1 ? "student" : "students"} signed in with Google
      </p>
      {items.length === 0 ? (
        <div className="rounded-(--radius-card) border border-dashed border-ink-300 bg-surface px-6 py-14 text-center">
          <p className="font-semibold text-ink-800">No students yet.</p>
          <p className="mt-1 text-sm text-muted">Students appear here after they first sign in to the Student Portal with Google.</p>
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-(--radius-card) border border-border bg-surface">
          {items.map((s) => {
            const active = s.entitlements.filter((e) => e.status === "ACTIVE");
            return (
              <li key={s.id}>
                <Link href={`/admin/students/${s.id}`} className="flex flex-col gap-2 p-4 transition-colors hover:bg-ink-50 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink-950">{s.name}</p>
                    <p className="truncate text-sm text-ink-500">{s.email}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-3 text-sm text-ink-500">
                    <span>{active.length ? active.map((e) => e.programme.title).join(", ") : "No active course"}</span>
                    <span className="whitespace-nowrap">Joined {formatDate(s.createdAt)}</span>
                    {s.disabled && <StatusBadge status="REJECTED" label="Disabled" />}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination page={page} pageCount={pageCount} hrefFor={(n) => `/admin/students?${new URLSearchParams({ ...(filters.q ? { q: filters.q } : {}), page: String(n) })}`} />
    </>
  );
}

export default function StudentsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <AdminPageHeader title="Students" lead="Google accounts that have signed in to the Student Portal, their courses and access." />
      <Suspense fallback={<LoadingPanel rows={8} />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </>
  );
}
