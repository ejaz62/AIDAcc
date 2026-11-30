import type { Metadata } from "next";
import { Suspense } from "react";
import { AlertTriangle } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/features/admin/session";
import { AdminPageHeader, formatDateTime, LoadingPanel, Panel } from "@/features/admin/ui";
import { leadFinderConfig } from "@/features/leads/lead-finder";
import { searchesThisMonth } from "@/features/leads/service";
import { LeadFinder } from "@/features/leads/lead-finder-form";

export const metadata: Metadata = { title: "Lead Finder" };

async function LeadFinderPanel() {
  const actor = await requireAdmin();
  const config = leadFinderConfig();
  const db = getDb();
  const [used, recent] = await Promise.all([
    searchesThisMonth(db),
    db.leadSearch.findMany({
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, businessType: true, location: true, status: true, resultCount: true, createdAt: true, staffEmail: true },
    }),
  ]);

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
      {recent.length > 0 && (
        <Panel title="Recent searches">
          <ul className="divide-y divide-border text-sm">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="font-medium text-ink-900">
                  {r.businessType} · {r.location}
                </span>
                <span className="text-ink-500">
                  {r.status === "OK" ? `${r.resultCount} businesses` : "Failed"} · {formatDateTime(r.createdAt)}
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
        lead="Find local businesses on Google Maps that may need a website or a WhatsApp AI assistant. Businesses without a website are listed first."
      />
      <Suspense fallback={<LoadingPanel rows={4} />}>
        <LeadFinderPanel />
      </Suspense>
    </>
  );
}
