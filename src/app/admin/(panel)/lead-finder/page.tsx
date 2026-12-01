import type { Metadata } from "next";
import { Suspense } from "react";
import { AlertTriangle } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/features/admin/session";
import { AdminPageHeader, formatDateTime, LoadingPanel, Panel } from "@/features/admin/ui";
import { leadFinderConfig } from "@/features/leads/lead-finder";
import { searchesThisMonth, STAFF_RESERVE } from "@/features/leads/service";
import { FREE_SEARCHES, LEAD_PACK } from "@/features/leads/credits";
import { GrantSearchesForm } from "@/features/leads/admin-forms";
import { LeadFinder } from "@/features/leads/lead-finder-form";

export const metadata: Metadata = { title: "Lead Finder" };

async function LeadFinderPanel() {
  const actor = await requireAdmin();
  const config = leadFinderConfig();
  const db = getDb();
  const [used, recent, grants] = await Promise.all([
    searchesThisMonth(db),
    db.leadSearch.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, businessType: true, location: true, status: true, resultCount: true, createdAt: true, staffEmail: true, student: { select: { email: true } } },
    }),
    db.leadCreditGrant.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, searches: true, amountPkr: true, note: true, createdAt: true, student: { select: { name: true, email: true } } },
    }),
  ]);
  const studentLimit = Math.max(0, config.monthlyLimit - STAFF_RESERVE);

  return (
    <div className="space-y-6">
      {!config.token && (
        <div className="flex gap-2 rounded-(--radius-control) border border-warning-200 bg-warning-50 p-3.5 text-sm text-warning-900">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Not connected to Apify yet. Add your Apify API token as <strong>APIFY_TOKEN</strong> in Vercel (Settings → Environment Variables),
            then redeploy.
          </span>
        </div>
      )}
      <LeadFinder senderName={actor.name} usedThisMonth={used} monthlyLimit={config.monthlyLimit} connected={Boolean(config.token)} />

      <Panel title="Add paid searches (pay as you go)">
        <p className="mb-4 text-sm text-ink-600">
          When someone pays {LEAD_PACK.pricePkrLabel} for {LEAD_PACK.searches} searches, check the payment has arrived, then enter the Gmail
          they signed in to the Lead Finder with. Free searches: {FREE_SEARCHES.student} for students with an active course;{" "}
          {FREE_SEARCHES.visitor === 0 ? "none for everyone else (they buy a pack first)" : `${FREE_SEARCHES.visitor} for everyone else`}. Users can search until {studentLimit} searches have been used this month; the last{" "}
          {STAFF_RESERVE} are kept for you.
        </p>
        <GrantSearchesForm />
        {grants.length > 0 && (
          <ul className="mt-6 divide-y divide-border border-t border-border text-sm">
            {grants.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="font-medium text-ink-900">
                  {g.student.name} · {g.student.email}
                </span>
                <span className="text-ink-500">
                  +{g.searches} searches · PKR {g.amountPkr.toLocaleString("en-PK")}
                  {g.note ? ` · ${g.note}` : ""} · {formatDateTime(g.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {recent.length > 0 && (
        <Panel title="Recent searches">
          <ul className="divide-y divide-border text-sm">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="font-medium text-ink-900">
                  {r.businessType} · {r.location}
                  <span className="ml-2 text-xs font-normal text-ink-500">{r.student ? r.student.email : "Staff"}</span>
                </span>
                <span className="text-ink-500">
                  {r.status === "OK" ? `${r.resultCount} businesses` : r.status === "RUNNING" ? "Running…" : "Failed"} · {formatDateTime(r.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

export default function LeadFinderPage() {
  return (
    <>
      <AdminPageHeader
        title="Lead Finder"
        lead="Your own searches, paid searches for students and visitors, and recent activity. The public page is at /lead-finder."
      />
      <Suspense fallback={<LoadingPanel rows={4} />}>
        <LeadFinderPanel />
      </Suspense>
    </>
  );
}
