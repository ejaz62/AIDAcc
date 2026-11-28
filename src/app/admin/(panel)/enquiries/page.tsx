import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db";
import { cn } from "@/lib/cn";
import { requireAdmin } from "@/features/admin/session";
import { AdminPageHeader, formatDateTime, LoadingPanel, Pagination, StatusBadge } from "@/features/admin/ui";
import { categoryLabel, ENQUIRY_STATUSES, enquiryFiltersSchema, listEnquiries, SOURCE_LABELS } from "@/features/enquiries/enquiries";

export const metadata: Metadata = { title: "Student enquiries" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Results({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const filters = enquiryFiltersSchema.parse(await searchParams);
  const { items, total, page, pageCount } = await listEnquiries(getDb(), filters);
  const tab = (value: string | undefined, label: string) => (
    <Link
      key={label}
      href={value ? `/admin/enquiries?status=${value}` : "/admin/enquiries"}
      aria-current={filters.status === value ? "page" : undefined}
      className={cn(
        "rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ring-inset",
        filters.status === value ? "bg-ink-950 text-white ring-ink-950" : "bg-surface text-ink-700 ring-ink-200 hover:bg-ink-100",
      )}
    >
      {label}
    </Link>
  );
  return (
    <>
      <div className="mb-5 flex flex-wrap gap-2">
        {tab(undefined, "All")}
        {ENQUIRY_STATUSES.map((s) => tab(s.value, s.label))}
      </div>
      <p className="mb-3 text-sm text-muted">
        {total} {total === 1 ? "enquiry" : "enquiries"}
      </p>
      {items.length === 0 ? (
        <div className="rounded-(--radius-card) border border-dashed border-ink-300 bg-surface px-6 py-14 text-center">
          <p className="font-semibold text-ink-800">No enquiries here.</p>
          <p className="mt-1 text-sm text-muted">Requests that Ask AIDA hands to staff, and help requests from the Student Portal, appear here.</p>
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-(--radius-card) border border-border bg-surface">
          {items.map((e) => (
            <li key={e.id}>
              <Link href={`/admin/enquiries/${e.id}`} className={cn("flex flex-col gap-2 p-4 transition-colors hover:bg-ink-50 sm:flex-row sm:items-center sm:justify-between sm:px-5", !e.seenAt && "bg-brand-50/50")}>
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-semibold text-ink-950">
                    <span className="truncate">{e.name}</span>
                    {!e.seenAt && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[0.65rem] font-bold tracking-wide text-white uppercase">New</span>}
                  </p>
                  <p className="truncate text-sm text-ink-500">
                    {e.reference} · {categoryLabel(e.category)} · {SOURCE_LABELS[e.source] ?? e.source}
                    {e.assignedTo && ` · ${e.assignedTo.name}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-sm text-ink-500">
                  <span className="whitespace-nowrap">{formatDateTime(e.createdAt)}</span>
                  <StatusBadge status={e.status} label={ENQUIRY_STATUSES.find((s) => s.value === e.status)?.label ?? e.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pageCount={pageCount} hrefFor={(n) => `/admin/enquiries?${new URLSearchParams({ ...(filters.status ? { status: filters.status } : {}), page: String(n) })}`} />
    </>
  );
}

export default function EnquiriesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <AdminPageHeader title="Student enquiries" lead="Refunds, payment checks, lost codes, Gmail changes, access problems and complaints that need a staff decision." />
      <Suspense fallback={<LoadingPanel rows={8} />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </>
  );
}
