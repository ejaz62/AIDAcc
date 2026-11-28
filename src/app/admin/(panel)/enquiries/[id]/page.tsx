import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Mail, MessageCircle } from "lucide-react";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/features/admin/session";
import { formatDateTime, LoadingPanel, Panel, StatusBadge } from "@/features/admin/ui";
import { whatsappLink } from "@/features/admission/admin";
import { categoryLabel, ENQUIRY_STATUSES, enquiryIdSchema, openEnquiry, SOURCE_LABELS } from "@/features/enquiries/enquiries";
import { EnquiryNoteForm, EnquiryUpdateForm } from "@/features/enquiries/admin-forms";

export const metadata: Metadata = { title: "Student enquiry" };

async function EnquiryDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!enquiryIdSchema.safeParse(id).success) notFound();
  const db = getDb();
  const [e, staff] = await Promise.all([openEnquiry(db, id), db.user.findMany({ where: { disabled: false }, select: { id: true, name: true }, orderBy: { name: "asc" } })]);
  if (!e) notFound();

  return (
    <>
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold text-ink-950 sm:text-3xl">{e.name}</h1>
          <p className="mt-1 text-muted">
            {e.reference} · {categoryLabel(e.category)} · {SOURCE_LABELS[e.source] ?? e.source} · {formatDateTime(e.createdAt)}
          </p>
        </div>
        <StatusBadge status={e.status} label={ENQUIRY_STATUSES.find((s) => s.value === e.status)?.label ?? e.status} />
      </div>

      <div className="mb-6 flex flex-wrap gap-3">
        {e.whatsapp && (
          <a href={whatsappLink(e.whatsapp)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-(--radius-control) bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
            <MessageCircle className="size-4" aria-hidden /> WhatsApp {e.whatsapp}
          </a>
        )}
        {e.email && (
          <a href={`mailto:${e.email}?subject=${encodeURIComponent(`Your AIDA request ${e.reference}`)}`} className="inline-flex items-center gap-2 rounded-(--radius-control) border border-ink-300 bg-surface px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-ink-50">
            <Mail className="size-4" aria-hidden /> Email {e.email}
          </a>
        )}
        {e.studentId && (
          <Link href={`/admin/students/${e.studentId}`} className="inline-flex items-center gap-2 rounded-(--radius-control) border border-ink-300 bg-surface px-4 py-2.5 text-sm font-semibold text-ink-800 hover:bg-ink-50">
            Open student (signed in with Google)
          </Link>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Request">
            <p dir="auto" className="text-sm whitespace-pre-line text-ink-900">{e.message}</p>
          </Panel>
          {e.context && (
            <Panel title="Ask AIDA conversation">
              <p dir="auto" className="max-h-96 overflow-y-auto rounded-(--radius-control) bg-ink-50 p-4 text-sm whitespace-pre-line text-ink-800">
                {e.context}
              </p>
            </Panel>
          )}
          <Panel title="Replies and notes">
            <EnquiryNoteForm id={e.id} />
            {e.notes.length > 0 && (
              <ul className="mt-6 space-y-4">
                {e.notes.map((n) => (
                  <li key={n.id} className={n.kind === "RESPONSE" ? "rounded-(--radius-control) border border-emerald-200 bg-emerald-50 p-4" : "rounded-(--radius-control) bg-ink-50 p-4"}>
                    <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">{n.kind === "RESPONSE" ? "Reply to student" : "Internal note"}</p>
                    <p className="mt-1 text-sm whitespace-pre-line text-ink-800">{n.body}</p>
                    <p className="mt-2 text-xs text-ink-500">
                      {n.authorEmail} · {formatDateTime(n.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title="Follow-up">
            <EnquiryUpdateForm id={e.id} status={e.status} assignedToId={e.assignedTo?.id ?? null} staff={staff} />
          </Panel>
          <Panel title="Contact">
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="font-medium text-ink-500">Email</dt>
                <dd className="break-words text-ink-900">{e.email ?? "Not given"}</dd>
              </div>
              <div>
                <dt className="font-medium text-ink-500">WhatsApp</dt>
                <dd className="text-ink-900">{e.whatsapp ?? "Not given"}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>
    </>
  );
}

export default function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <Link href="/admin/enquiries" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-950">
        <ArrowLeft className="size-4" aria-hidden /> All enquiries
      </Link>
      <Suspense fallback={<LoadingPanel rows={8} />}>
        <EnquiryDetail params={params} />
      </Suspense>
    </>
  );
}
