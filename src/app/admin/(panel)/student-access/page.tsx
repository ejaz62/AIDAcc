import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Plus, Search } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/form";
import { getDb } from "@/lib/db";
import { cn } from "@/lib/cn";
import { requireAdmin } from "@/features/admin/session";
import { AdminPageHeader, formatDate, LoadingPanel, Pagination, StatusBadge } from "@/features/admin/ui";
import { ACCESS_STATUS_LABELS } from "@/features/portal/access";
import { listPayments, paymentFiltersSchema, type PaymentFilters } from "@/features/portal/admin";

export const metadata: Metadata = { title: "Student access" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const FILTERS = [
  { value: "", label: "All" },
  { value: "AWAITING_VERIFICATION", label: "Awaiting verification" },
  { value: "READY", label: "Ready to issue" },
  { value: "ISSUED", label: "Code issued" },
  { value: "REDEEMED", label: "Redeemed" },
];

function query(f: PaymentFilters, extra: Record<string, string | number> = {}) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.status) p.set("status", f.status);
  for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

const money = (amount: { toString(): string }, currency: string) => `${currency} ${Number(amount.toString()).toLocaleString("en-GB")}`;

async function Results({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const filters = paymentFiltersSchema.parse(await searchParams);
  const { items, total, page, pageCount } = await listPayments(getDb(), filters);
  const filtered = Boolean(filters.q || filters.status);

  return (
    <>
      <form method="get" role="search" className="mb-5 grid gap-3 rounded-(--radius-card) border border-border bg-surface p-4 md:grid-cols-[minmax(14rem,1fr)_minmax(0,14rem)_auto]">
        <label className="relative">
          <span className="sr-only">Search by name, Gmail or reference</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <input name="q" defaultValue={filters.q} placeholder="Search name, Gmail or reference" className={cn(inputClasses(), "py-2.5 pl-10")} />
        </label>
        <label>
          <span className="sr-only">Status</span>
          <select name="status" defaultValue={filters.status ?? ""} className={cn(inputClasses(), "py-2.5")}>
            {FILTERS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-2">
          <button type="submit" className={buttonClasses({ size: "md", className: "flex-1" })}>
            Apply
          </button>
          {filtered && (
            <Link href="/admin/student-access" className={buttonClasses({ variant: "ghost", size: "md" })}>
              Clear
            </Link>
          )}
        </div>
      </form>

      <p className="mb-3 text-sm text-muted">
        {total} {total === 1 ? "payment" : "payments"}
      </p>

      {items.length === 0 ? (
        <div className="rounded-(--radius-card) border border-dashed border-ink-300 bg-surface px-6 py-14 text-center">
          <p className="font-semibold text-ink-800">{filtered ? "Nothing matches these filters." : "No payments recorded yet."}</p>
          <p className="mt-1 text-sm text-muted">Record a student&apos;s payment to generate their activation code.</p>
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-(--radius-card) border border-border bg-surface">
          {items.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/student-access/${p.id}`} className="flex flex-col gap-2 p-4 transition-colors hover:bg-ink-50 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink-950">{p.studentName}</p>
                  <p className="truncate text-sm text-ink-500">
                    {p.email} · {p.programme.title}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-3 text-sm text-ink-500">
                  <span className="whitespace-nowrap">{money(p.amount, p.currency)}</span>
                  <span className="whitespace-nowrap">Paid {formatDate(p.paidOn)}</span>
                  <StatusBadge status={p.access} label={ACCESS_STATUS_LABELS[p.access]} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pageCount={pageCount} hrefFor={(n) => `/admin/student-access${query(filters, { page: n })}`} />
    </>
  );
}

export default function StudentAccessPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <AdminPageHeader
        title="Student access"
        lead="Record and verify payments, then generate each student's single-use activation code for the Student Portal."
        actions={
          <Link href="/admin/student-access/new" className={buttonClasses({ size: "md" })}>
            <Plus className="size-4" aria-hidden /> Record a payment
          </Link>
        }
      />
      <Suspense fallback={<LoadingPanel rows={8} />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </>
  );
}
