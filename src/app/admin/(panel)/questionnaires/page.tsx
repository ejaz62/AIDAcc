import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, Search } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { inputClasses } from "@/components/ui/form";
import { requireAdmin } from "@/features/admin/session";
import { AdminPageHeader, LoadingPanel, Pagination, Panel, StatusBadge } from "@/features/admin/ui";
import { AdvisorPanel, ShareLink } from "@/features/questionnaire/admin-forms";
import { WHATSAPP_LABELS } from "@/features/questionnaire/delivery";
import { answerText, INDUSTRIES } from "@/features/questionnaire/questions";
import { formatPkt, LEAD_STATUSES, leadStatusLabel, listQuestionnaires, questionnaireFiltersSchema, type QuestionnaireFilters } from "@/features/questionnaire/service";
import { receiptsConfigured, whatsappConfig } from "@/features/questionnaire/whatsapp";
import { cn } from "@/lib/cn";
import { getDb } from "@/lib/db";
import { getSiteUrl } from "@/lib/site-config";

export const metadata: Metadata = { title: "Business questionnaires" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function hrefFor(f: QuestionnaireFilters, page: number) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, page })) if (v) p.set(k, String(v));
  return `/admin/questionnaires?${p}`;
}

async function SetupNotice() {
  await requireAdmin();
  const ready = whatsappConfig();
  if (ready && receiptsConfigured()) return null;
  return (
    <div className="flex gap-2.5 rounded-(--radius-control) border border-warning-200 bg-warning-50 p-4 text-sm text-warning-900">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        {ready ? (
          <>
            <strong>WhatsApp receipts are not set up.</strong> Questionnaires are sent, but AIDA cannot see whether they arrived.
          </>
        ) : (
          <>
            <strong>Automatic WhatsApp is not set up yet.</strong> Every questionnaire is saved and shown here, but nothing is sent to WhatsApp.
          </>
        )}{" "}
        The steps are in DEPLOYMENT.md.
      </p>
    </div>
  );
}

async function Results({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const filters = questionnaireFiltersSchema.parse(await searchParams);
  const { items, total, page, pageCount } = await listQuestionnaires(getDb(), filters);
  const filtered = Boolean(filters.q || filters.industry || filters.status || filters.lead || filters.from || filters.to);
  const select = cn(inputClasses(), "py-2.5");
  return (
    <>
      <form method="get" role="search" key={hrefFor(filters, 1)} className="mb-5 grid gap-3 rounded-(--radius-card) border border-border bg-surface p-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="relative sm:col-span-2">
          <span className="sr-only">Search by business name</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-400" aria-hidden />
          <input name="q" defaultValue={filters.q} placeholder="Business, contact person or reference" className={cn(select, "pl-10")} />
        </label>
        <select name="industry" aria-label="Industry" defaultValue={filters.industry ?? ""} className={select}>
          <option value="">All industries</option>
          {INDUSTRIES.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
        <select name="status" aria-label="Lead status" defaultValue={filters.status ?? ""} className={select}>
          <option value="">All statuses</option>
          {LEAD_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <select name="lead" aria-label="New or existing lead" defaultValue={filters.lead ?? ""} className={select}>
          <option value="">New and existing leads</option>
          <option value="new">First questionnaire</option>
          <option value="existing">Has answered before</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-ink-600">
          From
          <input type="date" name="from" defaultValue={filters.from} className={select} />
        </label>
        <label className="flex items-center gap-2 text-sm text-ink-600">
          To
          <input type="date" name="to" defaultValue={filters.to} className={select} />
        </label>
        <div className="flex gap-2">
          <button type="submit" className={buttonClasses({ className: "flex-1" })}>
            Show
          </button>
          {filtered && (
            <Link href="/admin/questionnaires" className={buttonClasses({ variant: "secondary" })}>
              Clear
            </Link>
          )}
        </div>
      </form>

      <p className="mb-3 text-sm text-muted">
        {total} {total === 1 ? "questionnaire" : "questionnaires"}
      </p>
      {items.length === 0 ? (
        <div className="rounded-(--radius-card) border border-dashed border-ink-300 bg-surface px-6 py-14 text-center">
          <p className="font-semibold text-ink-800">{filtered ? "Nothing matches these filters." : "No questionnaires yet."}</p>
          <p className="mt-1 text-sm text-muted">{filtered ? "Try a different search." : "Open or share the link above to receive the first one."}</p>
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-(--radius-card) border border-border bg-surface">
          {items.map((i) => (
            <li key={i.id}>
              <Link href={`/admin/questionnaires/${i.id}`} className={cn("flex flex-col gap-2.5 p-4 transition-colors hover:bg-ink-50 sm:px-5 lg:flex-row lg:items-center lg:justify-between", !i.seenAt && "bg-brand-50/50")}>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-ink-950">
                    <span dir="auto" className="min-w-0 break-words">{i.businessName}</span>
                    {!i.seenAt && <span className="rounded-full bg-red-600 px-2 py-0.5 text-[0.65rem] font-bold tracking-wide text-white uppercase">Unread</span>}
                    {i.existingLead && <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-700">Has answered before</span>}
                  </p>
                  <p className="mt-0.5 text-sm break-words text-ink-500">
                    {answerText(i, "industries")} · {i.location}
                  </p>
                  <p className="mt-0.5 text-sm text-ink-500">
                    {i.contactName} · {i.contactPhone} · {i.reference} · {formatPkt(i.createdAt)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <StatusBadge status={i.whatsappStatus} label={i.whatsappStatus === "NOT_CONFIGURED" ? WHATSAPP_LABELS.NOT_CONFIGURED : `WhatsApp: ${WHATSAPP_LABELS[i.whatsappStatus]}`} />
                  <StatusBadge status={i.leadStatus} label={leadStatusLabel(i.leadStatus)} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} pageCount={pageCount} hrefFor={(n) => hrefFor(filters, n)} />
    </>
  );
}

export default function QuestionnairesPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <AdminPageHeader title="Business questionnaires" lead="Prospective clients and their answers." />
      <div className="mb-6 space-y-6">
        <Suspense fallback={null}>
          <SetupNotice />
        </Suspense>
        <Panel title="Questionnaire link">
          <ShareLink url={new URL("/business-questionnaire", getSiteUrl()).toString()} />
        </Panel>
      </div>
      <Suspense fallback={<LoadingPanel rows={8} />}>
        <Results searchParams={searchParams} />
      </Suspense>
      <Panel title="Ask the AI Employee" className="mt-6">
        <AdvisorPanel placeholder="What should we offer to … ? (write the business name)" />
      </Panel>
    </>
  );
}
